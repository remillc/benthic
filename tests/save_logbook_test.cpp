// SPDX-License-Identifier: GPL-2.0
// save_logbook_file (desktop: a file logbook is saved with Subsurface's File > Save As).
// Without network.
//
// usage: save-logbook <dive-file> <new-folder>
//
// Loads <dive-file> into a local git log in <new-folder>, adds an unused dive site, a
// dive computer nickname and the log's autogroup setting, makes a trip lose its last dive,
// writes the log with save_logbook_file and reads the file again: dives, trips, sites
// (unused one included) and settings are the ones in memory. The same log written
// with export_dives (every dive selected) loses the unused site and the nickname.
// A trip left without dive is dropped by Subsurface's core itself (a trip lives through its dives).
// Prints "PASS: ..." lines; exit status 0 when all pass, 1 otherwise.
#include "core/libbenthic/benthic.h"
#include "core/libbenthic/internal.h"

#include "core/dive.h"
#include "core/divelog.h"
#include "core/divesite.h"
#include "core/device.h"
#include "core/trip.h"

#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include <zlib.h>

using namespace benthic;

static int failures = 0;

static void check(bool ok, const std::string &what)
{
	printf("%s: %s\n", ok ? "PASS" : "FAIL", what.c_str());
	if (!ok)
		failures++;
}

static std::string read_file(const std::string &path)
{
	std::ifstream f(path, std::ios::binary);
	std::stringstream ss;
	ss << f.rdbuf();
	return ss.str();
}

static bool has_site(const std::string &name)
{
	for (auto &ds: divelog.sites)
		if (ds->name == name)
			return true;
	return false;
}

static bool has_nickname(const std::string &nick)
{
	for (auto &d: divelog.devices)
		if (d.nickName == nick)
			return true;
	return false;
}

int main(int argc, char **argv)
{
	if (argc != 3) {
		fprintf(stderr, "usage: %s <dive-file> <new-folder>\n", argv[0]);
		return 1;
	}
	init();
	std::string folder = argv[2], json, error;
	if (import_file(argv[1], folder + "[main]", error) <= 0 || list_dives(folder + "[main]", json, error)) {
		printf("FAIL: cannot create the log: %s\n", error.c_str());
		return 1;
	}
	check(save_logbook_file("", error) != 0 && error == "BAD_REQUEST", "an empty path is refused");

	// A site no dive uses, a nickname, the autogroup setting.
	const std::string site_name = "Unused test site";
	check(site_create(site_name, 12345678, 23456789, json, error) == 0 && has_site(site_name), "an unused site is added");
	check(create_device_node(divelog.devices, "Test model", "SER-4242", "My test computer") >= 0 && has_nickname("My test computer"),
	      "a dive computer nickname is added");
	// A log whose file says autogroup is on: the core sees it off, the save writes it back.
	internal::file_autogroup = true;
	check(!divelog.autogroup, "the core's autogroup is off in memory");

	// A trip that loses its last dive, and the trips that stay.
	dive *first = divelog.dives[0].get();
	std::string trip_json;
	check(trip_create({ first->id }, trip_json, error) == 0 && first->divetrip, "a trip is made for a dive");
	if (first->divetrip && trip_remove_dive(first->id, json, error) != 0)
		printf("note: trip_remove_dive: %s\n", error.c_str());
	size_t trips_in_memory = divelog.trips.size(), dives_in_memory = divelog.dives.size(), sites_in_memory = divelog.sites.size();
	size_t with_trip = 0;
	for (auto &d: divelog.dives)
		if (d->divetrip)
			with_trip++;
	check(trips_in_memory > 0, "the log has trips");
	printf("note: %zu trips, %zu dives (%zu in a trip), %zu sites in memory\n", trips_in_memory, dives_in_memory, with_trip, sites_in_memory);

	std::string file = folder + "-saved.ssrf";
	remove(file.c_str());
	check(save_logbook_file(file, error) == 0, "the log is written");
	std::string text = read_file(file);
	check(text.find("<divelog program='subsurface'") == 0, "the file is a Subsurface log");
	check(text.find(site_name) != std::string::npos, "the unused site is in the file");
	check(text.find("My test computer") != std::string::npos, "the nickname is in the file");
	check(text.find("<autogroup") != std::string::npos, "the autogroup setting is in the file");

	// The same log through the export of selected dives.
	std::vector<int> ids;
	for (auto &d: divelog.dives)
		ids.push_back(d->id);
	std::string exported = folder + "-exported.ssrf";
	check(export_dives(ids, "ssrf", false, exported, error) == 0, "export of every dive works");
	std::string etext = read_file(exported);
	check(etext.find(site_name) == std::string::npos && etext.find("My test computer") == std::string::npos,
	      "the export of selected dives loses the unused site and the nickname");

	// The staged export deflated in place (deflate_file): a raw DEFLATE stream that inflates back to the plain
	// export, with the uncompressed size, the CRC-32 and the SHA-256 of the plain bytes.
	{
		std::string json;
		check(deflate_file(exported, json, error) == 0, "deflate_file works on the export: " + error);
		std::string packed = read_file(exported);
		std::string plain(etext.size(), 0);
		z_stream zs = {};
		bool inflated = inflateInit2(&zs, -15) == Z_OK;
		if (inflated) {
			zs.next_in = (Bytef *)packed.data();
			zs.avail_in = packed.size();
			zs.next_out = (Bytef *)&plain[0];
			zs.avail_out = plain.size();
			inflated = inflate(&zs, Z_FINISH) == Z_STREAM_END && zs.avail_out == 0;
			inflateEnd(&zs);
		}
		check(inflated && plain == etext, "the deflated file inflates (raw, windowBits -15) to the plain export");
		check(packed.size() < etext.size(), "the deflated file is smaller");
		unsigned long crc = crc32(0L, (const Bytef *)etext.data(), etext.size());
		check(json.find("\"size\":" + std::to_string(etext.size()) + ",") != std::string::npos &&
			      json.find("\"compressedSize\":" + std::to_string(packed.size()) + ",") != std::string::npos &&
			      json.find("\"crc32\":" + std::to_string(crc) + ",") != std::string::npos,
		      "the answer has the sizes and the CRC-32: " + json);
		// SHA-256 of "abc" (FIPS 180-4) and of the empty file; a file that does not exist.
		std::string abc = folder + "-abc.txt", empty = folder + "-empty.txt";
		std::ofstream(abc, std::ios::binary) << "abc";
		std::ofstream(empty, std::ios::binary);
		check(deflate_file(abc, json, error) == 0 &&
			      json.find("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") != std::string::npos,
		      "SHA-256 of abc: " + json);
		check(deflate_file(empty, json, error) == 0 && json.find("\"size\":0,") != std::string::npos &&
			      json.find("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") != std::string::npos,
		      "SHA-256 of an empty file: " + json);
		check(deflate_file(folder + "-missing.bin", json, error) != 0 && error == "NOT_FOUND", "a missing file is NOT_FOUND");
	}

	// Read the file again.
	if (import_file(file, folder + "-reloaded[main]", error) <= 0) {
		printf("FAIL: cannot read the saved file: %s\n", error.c_str());
		return 1;
	}
	check(divelog.dives.size() == dives_in_memory, "the reloaded log has the same dives");
	check(has_site(site_name), "the reloaded log has the unused site");
	check(has_nickname("My test computer"), "the reloaded log has the nickname");
	check(internal::file_autogroup && !divelog.autogroup,
	      "the reloaded log keeps the file's autogroup, the core sees it off");
	size_t reloaded_with_trip = 0;
	for (auto &d: divelog.dives)
		if (d->divetrip)
			reloaded_with_trip++;
	check(reloaded_with_trip == with_trip && divelog.trips.size() == trips_in_memory, "the reloaded log has the same trips");
	// Task 2026-11-23-369: with autogroup on in the file, Benthic never makes a trip by itself.
	// The reloaded log (autogroup on in its file) is listed: process_loaded_dives() must not group.
	std::string json2;
	check(list_dives(folder + "-reloaded[main]", json2, error) == 0, "the autogroup log is listed");
	check(divelog.trips.size() == trips_in_memory, "load: no new trip");
	size_t dives_before = divelog.dives.size();
	// An import of dives from different days, from a file with autogroup on.
	std::string xml = folder + "-days.ssrf";
	{
		std::ofstream f(xml);
		f << "<divelog program='subsurface' version='3'>\n<settings>\n  <autogroup state='1' />\n</settings>\n<divesites>\n</divesites>\n<dives>\n";
		const char *days[] = { "2012-03-01", "2012-03-02", "2012-03-03" };
		for (int i = 0; i < 3; i++)
			f << "<dive number='" << (i + 1) << "' date='" << days[i] << "' time='10:00:00' duration='30:00 min' />\n";
		f << "</dives>\n</divelog>\n";
	}
	int import_ret = import_dives(xml, "test", json2, error);
	check(import_ret == 0, "the three dives are imported: " + error);
	check(divelog.dives.size() == dives_before + 3, "three dives came in");
	size_t new_trips = 0;
	for (auto &d: divelog.dives)
		if (d->when >= 1330560000 && d->when < 1330905600 && d->divetrip)
			new_trips++;
	check(new_trips == 0 && divelog.trips.size() == trips_in_memory, "import: no new trip");
	// A manual dive next to the imported ones.
	check(create_dive("{\"date\":\"2012-03-03T11:00\",\"durationSeconds\":1800,\"maxDepthMm\":10000}", json2, error) == 0,
	      "a manual dive is added");
	check(divelog.trips.size() == trips_in_memory, "createDive: no new trip");
	// A save writes the file's autogroup line unchanged.
	std::string file2 = folder + "-saved2.ssrf";
	check(save_logbook_file(file2, error) == 0, "the log is written again");
	check(read_file(file2).find("<autogroup") != std::string::npos && !divelog.autogroup,
	      "the file keeps its autogroup line, the core stays off");
	printf("%s\n", failures ? "FAILED" : "ALL PASSED");
	return failures ? 1 : 0;
}
