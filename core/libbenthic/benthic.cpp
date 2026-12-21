// SPDX-License-Identifier: GPL-2.0
#include "benthic.h"
#include "internal.h"
#include "bgit.h"
#include "remove_tree.h"

#include "core/device.h"
#include "core/dive.h"
#include "core/divecomputer.h"
#include "core/divelog.h"
#include "core/divesite.h"
#include "core/event.h"
#include "core/profile.h"
#include "core/extradata.h"
#include "core/sample.h"
#include "core/statistics.h"
#include "core/taxonomy.h"
#include "core/errorhelper.h"
#include "core/file.h"
#include "core/git-access.h"
#include "core/pref.h"
#include "core/qthelper.h"
#include "core/trip.h"
#include "core/compat/platform_https.h"

#include <algorithm>
#include <git2.h>
#include <cmath>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <sys/stat.h>
#include <cstring>
#include <ctime>
#include <filesystem>
#include <vector>
#include <zlib.h>

// core/compat/qthelper_compat.cpp: where the XSLT stylesheets are read from.
namespace benthic_compat {
extern std::string xslt_dir;
}

namespace benthic {

static void append_json_string(std::string &out, const std::string &s)
{
	out += '"';
	for (unsigned char c: s) {
		switch (c) {
		case '"': out += "\\\""; break;
		case '\\': out += "\\\\"; break;
		case '\n': out += "\\n"; break;
		case '\r': out += "\\r"; break;
		case '\t': out += "\\t"; break;
		default:
			if (c < 0x20) {
				char buf[8];
				snprintf(buf, sizeof(buf), "\\u%04x", c);
				out += buf;
			} else {
				out += static_cast<char>(c);
			}
		}
	}
	out += '"';
}

// The core keeps the dive's local time in a timestamp_t, without a time zone.
static std::string iso_date(timestamp_t when)
{
	time_t t = static_cast<time_t>(when);
	struct tm tm;
	gmtime_r(&t, &tm);
	char buf[32];
	strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%S", &tm);
	return buf;
}

static std::string repo_path(const std::string &repo)
{
	return repo.substr(0, repo.find('['));
}

// Address of the cloud log currently in `divelog`; empty for any other log.
static std::string loaded_cloud_url;

// Address of the log in memory; see internal::current_log().
static std::string current_log_path;

bool internal::file_autogroup = false;
internal::KeepFileAutogroup::KeepFileAutogroup() { divelog.autogroup = file_autogroup; }
internal::KeepFileAutogroup::~KeepFileAutogroup() { divelog.autogroup = false; }

static int load(const std::string &path, std::string &error)
{
	// Set by the core's git loader; cleared here for files and failed loads.
	loaded_git_commit.clear();
	current_log_path.clear();
	divelog.clear();
	// The dive computers' fingerprints are global in the core, not in
	// divelog: those of the log read before must not be saved into this one.
	// The loader fills the table again from the log.
	fingerprints.clear();
	int ret = parse_file(path.c_str(), &divelog);
	// Benthic never groups dives into trips by itself: the log's flag is kept
	// aside for the next save and the core sees it off (see internal.h).
	internal::file_autogroup = divelog.autogroup;
	divelog.autogroup = false;
	if (ret) {
		error = "Cannot read " + path + " (" + std::to_string(ret) + ")";
		internal::on_log_loaded();
		return -1;
	}
	current_log_path = path;
	internal::on_log_loaded();
	return 0;
}

// Port of QMLManager::consumeFinishedLoad() (mobile-widgets/qmlmanager.cpp),
// without the UI part.
void apply_log_prefs()
{
	/* Only apply unit system when the loaded file contained a "units" line.
	 * Without this guard, git_prefs.unit_system defaults to METRIC and would
	 * clobber the correct preference already loaded from the settings. */
	if (git_prefs_units_set) {
		prefs.unit_system = git_prefs.unit_system;
		if (git_prefs.unit_system == IMPERIAL)
			git_prefs.units = IMPERIAL_units;
		else if (git_prefs.unit_system == METRIC)
			git_prefs.units = SI_units;
		prefs.units = git_prefs.units;
	}
	prefs.tankbar = git_prefs.tankbar;
	prefs.show_ccr_setpoint = git_prefs.show_ccr_setpoint;
	prefs.show_ccr_sensors = git_prefs.show_ccr_sensors;
	prefs.pp_graphs.po2 = git_prefs.pp_graphs.po2;
}

// save-git names a dive's folder after its start time only (create_dive_name).
// When two dives share it, the second one written gets a "~<hash>" suffix, and
// which one is "second" depends on the path: a dive saved from its cache is
// inserted at once, in the dive order; a dive written afresh goes through
// new_directory(), which puts it at the front of the list, so the order is
// reversed. Resaving a log into its own repository (cache valid) therefore
// swapped the two names on every save. Writing every dive of such a group
// afresh gives the names a fresh save gives, every time. The divelog is sorted
// by start time first (comp_dives), so such dives are neighbours.
void uncache_shared_start_times()
{
	auto &dives = divelog.dives;
	for (size_t i = 1; i < dives.size(); ++i) {
		if (dives[i]->when != dives[i - 1]->when)
			continue;
		dives[i - 1]->invalidate_cache();
		dives[i]->invalidate_cache();
	}
}

int init()
{
	int ret = git_libgit2_init();
	return ret < 0 ? ret : 0;
}

bool log_exists(const std::string &repo)
{
	git_repository *r = nullptr;
	if (git_repository_open(&r, repo_path(repo).c_str()))
		return false;
	git_repository_free(r);
	return true;
}

// Read apart (its own divelog): the log loaded in memory is not touched.
// Reading a git log sets the loaded commit (set_git_id()), which the next
// save checks against its destination: it is put back.
int count_dives(const std::string &log, std::string &error)
{
	struct divelog other;
	std::string loaded = loaded_git_commit;
	bool failed = internal::read_import_file(log, other);
	loaded_git_commit = loaded;
	if (failed) {
		error = "IMPORT_FAILED";
		return -1;
	}
	return static_cast<int>(other.dives.size());
}

int import_file(const std::string &source, const std::string &repo, std::string &error)
{
	if (load(source, error))
		return -1;
	if (!log_exists(repo) && git_create_local_repo(repo)) {
		error = "Cannot create repository " + repo;
		return -1;
	}
	uncache_shared_start_times();
	internal::KeepFileAutogroup keep_autogroup;
	int ret = save_dives(repo.c_str(), true);
	if (ret) {
		error = "Cannot save to " + repo + " (" + std::to_string(ret) + ")";
		return -1;
	}
	return static_cast<int>(divelog.dives.size());
}

template <typename T>
static void append_json_array(std::string &out, const std::vector<T> &values)
{
	out += '[';
	for (size_t i = 0; i < values.size(); i++) {
		if (i)
			out += ',';
		out += std::to_string(values[i]);
	}
	out += ']';
}

// Thumbnail: about `points` pairs (time s, depth mm) taken from the samples
// of the first dive computer. In each time slice, the deepest sample is kept,
// to preserve the shape of the profile.
static std::vector<int> profile_summary(const struct dive &d, size_t points = 40)
{
	std::vector<int> out;
	if (d.dcs.empty() || d.dcs[0].samples.empty())
		return out;
	const auto &samples = d.dcs[0].samples;
	int end = samples.back().time.seconds;
	if (end <= 0)
		return out;
	out.push_back(0);
	out.push_back(0);
	size_t i = 0;
	for (size_t b = 1; b <= points; b++) {
		int limit = static_cast<int>((int64_t)end * b / points);
		const struct sample *best = nullptr;
		for (; i < samples.size() && samples[i].time.seconds <= limit; i++) {
			if (!best || samples[i].depth.mm > best->depth.mm)
				best = &samples[i];
		}
		if (best && best->time.seconds > out[out.size() - 2]) {
			out.push_back(best->time.seconds);
			out.push_back(best->depth.mm);
		}
	}
	if (out[out.size() - 2] != end) {
		out.push_back(end);
		out.push_back(samples.back().depth.mm);
	}
	return out;
}

std::string internal::profile_json(const struct dive &d)
{
	std::string json;
	append_json_array(json, profile_summary(d));
	return json;
}

static std::string site_name(const struct dive &d)
{
	return d.dive_site ? d.dive_site->name : std::string();
}

static void append_trip(std::string &json, const struct dive &d)
{
	json += ",\"trip\":";
	if (!d.divetrip) {
		json += "null";
		return;
	}
	json += "{\"id\":" + std::to_string(d.divetrip->id) + ",\"location\":";
	append_json_string(json, d.divetrip->location);
	json += ",\"autogen\":";
	json += d.divetrip->autogen ? "true" : "false";
	json += '}';
}

// The levels of a plan: the holds at one depth up to the last entered time.
// Subsurface saves that time, not which samples were entered.
static std::string plan_levels_json(const struct dive &d)
{
	const struct divecomputer &dc = d.dcs[0];
	std::string json = "[";
	bool first = true;
	int depth = 0, held = 0;
	auto flush = [&] {
		if (held > 0) {
			if (!first)
				json += ',';
			first = false;
			json += "{\"depthMm\":" + std::to_string(depth) + ",\"durationSeconds\":" + std::to_string(held) + '}';
		}
		held = 0;
	};
	const sample *previous = nullptr;
	for (const sample &s: dc.samples) {
		if (dc.last_manual_time.seconds && s.time.seconds > dc.last_manual_time.seconds)
			break;
		if (previous && s.depth.mm > 0 && s.depth.mm == previous->depth.mm) {
			if (s.depth.mm != depth)
				flush();
			depth = s.depth.mm;
			held += s.time.seconds - previous->time.seconds;
		} else {
			flush();
		}
		previous = &s;
	}
	flush();
	return json + ']';
}

int list_plans(std::string &json)
{
	json = "[";
	bool first = true;
	for (auto it = divelog.dives.rbegin(); it != divelog.dives.rend(); ++it) {
		const struct dive &d = **it;
		if (!internal::is_plan_only(d))
			continue;
		if (!first)
			json += ',';
		first = false;
		json += "{\"id\":" + std::to_string(d.id) + ",\"benthicId\":";
		append_json_string(json, internal::benthic_id_of(d));
		json += ",\"date\":";
		append_json_string(json, iso_date(d.when));
		json += ",\"when\":" + std::to_string(d.when) + ",\"site\":";
		append_json_string(json, site_name(d));
		json += ",\"maxDepthMm\":" + std::to_string(d.maxdepth.mm);
		json += ",\"durationSeconds\":" + std::to_string(d.duration.seconds);
		json += ",\"salinity\":" + std::to_string(d.salinity);
		json += ",\"surfacePressureMbar\":" + std::to_string(d.surface_pressure.mbar);
		json += ",\"profile\":";
		append_json_array(json, profile_summary(d));
		json += ",\"levels\":" + plan_levels_json(d);
		json += ",\"gases\":[";
		for (size_t i = 0; i < d.cylinders.size(); i++) {
			if (i)
				json += ',';
			json += "{\"o2Permille\":" + std::to_string(get_o2(d.cylinders[i].gasmix)) +
				",\"hePermille\":" + std::to_string(get_he(d.cylinders[i].gasmix)) + '}';
		}
		json += "],\"request\":";
		std::string request = internal::plan_extra_value(d.dcs[0], internal::PLAN_KEY, internal::LEGACY_PLAN_KEY);
		std::replace(request.begin(), request.end(), '\'', '"');
		append_json_string(json, request);
		json += ",\"title\":";
		std::string title = internal::plan_extra_value(d.dcs[0], internal::TITLE_KEY, internal::LEGACY_TITLE_KEY);
		append_json_string(json, title);
		json += '}';
	}
	json += ']';
	return 0;
}

static std::string dives_json()
{
	std::string json = "[";
	bool first = true;
	for (const auto &d: divelog.dives) {
		// Benthic ignores the "invalid" mark (to-do 27): an invalid dive is listed like any other.
		// Plans are listed by the planner only (list_plans).
		if (internal::is_plan_only(*d))
			continue;
		if (!first)
			json += ',';
		first = false;
		json += "{\"id\":" + std::to_string(d->id);
		json += ",\"number\":" + std::to_string(d->number);
		json += ",\"benthicId\":";
		append_json_string(json, internal::benthic_id_of(*d));
		json += ",\"date\":";
		append_json_string(json, iso_date(d->when));
		json += ",\"site\":";
		append_json_string(json, site_name(*d));
		json += ",\"maxDepthMm\":" + std::to_string(d->maxdepth.mm);
		json += ",\"durationSeconds\":" + std::to_string(d->duration.seconds);
		json += ",\"profile\":";
		append_json_array(json, profile_summary(*d));
		append_trip(json, *d);
		// No dive computer recorded it (task 2026-12-17-614): a download or an import may complete it.
		if (internal::noted_by_hand(*d))
			json += ",\"noted\":true";
		json += '}';
	}
	json += ']';
	return json;
}

static void append_names(std::string &json, const std::string &list)
{
	// Subsurface separates buddies and guides with commas.
	json += '[';
	bool first = true;
	size_t start = 0;
	while (start <= list.size()) {
		size_t comma = list.find(',', start);
		std::string name = list.substr(start, comma == std::string::npos ? std::string::npos : comma - start);
		size_t a = name.find_first_not_of(" \t"), b = name.find_last_not_of(" \t");
		if (a != std::string::npos) {
			if (!first)
				json += ',';
			first = false;
			append_json_string(json, name.substr(a, b - a + 1));
		}
		if (comma == std::string::npos)
			break;
		start = comma + 1;
	}
	json += ']';
}

// The profile of one dive computer of the dive, as get_dive gives it: its gas and setpoint changes (events), every event it
// recorded (computerEvents) and the samples the core works out from it (profile.cpp). Written for the principal computer at
// the top level of get_dive, and for each other computer in computerProfiles (task 2026-12-21-641).
static void append_profile(std::string &json, struct dive *d, const struct divecomputer *dc)
{
	json += ",\"events\":[";
	bool first = true;
	if (dc) {
		for (const auto &ev: dc->events) {
			// A setpoint change ("SP change", as profile.cpp's check_setpoint_events() reads
			// it). The one at 0:00 is also Subsurface's marker of a rebreather dive: changing
			// the dive mode writes it with the default setpoint (update_setpoint_events()).
			if (ev.name == "SP change") {
				if (!first)
					json += ',';
				first = false;
				json += "{\"type\":\"setpoint\",\"timeSeconds\":" + std::to_string(ev.time.seconds);
				json += ",\"mbar\":" + std::to_string(ev.value) + '}';
				continue;
			}
			if (!ev.is_gaschange())
				continue;
			if (!first)
				json += ',';
			first = false;
			int cyl = d->get_cylinder_index(ev, *dc);
			json += "{\"type\":\"gaschange\",\"timeSeconds\":" + std::to_string(ev.time.seconds);
			json += ",\"cylinder\":" + std::to_string(cyl);
			json += '}';
		}
	}
	json += ']';

	// Every event the dive computer recorded (task 2026-12-21-639, drawn on the depth curve), as
	// libdivecomputer gave it and Subsurface keeps it (core/event.h): its libdivecomputer type, its
	// name (Subsurface's English name, or the computer's own text for SAMPLE_EVENT_STRING), its flags
	// (SAMPLE_FLAGS_BEGIN / _END, the severity bits; a gas change keeps its cylinder there), its time
	// and its raw value. A gas change also gives its cylinder (get_cylinder_index(), as above). The
	// app chooses what to draw (app/src/lib/profile-events.js), as the desktop's DiveEventItem does.
	json += ",\"computerEvents\":[";
	if (dc) {
		bool first_event = true;
		for (const auto &ev: dc->events) {
			if (!first_event)
				json += ',';
			first_event = false;
			json += "{\"type\":" + std::to_string(ev.type);
			json += ",\"name\":";
			append_json_string(json, ev.name);
			json += ",\"flags\":" + std::to_string(ev.flags);
			json += ",\"timeSeconds\":" + std::to_string(ev.time.seconds);
			json += ",\"value\":" + std::to_string(ev.value);
			if (ev.is_gaschange())
				json += ",\"cylinder\":" + std::to_string(d->get_cylinder_index(ev, *dc));
			json += '}';
		}
	}
	json += ']';

	// Profile computed by the core (profile.cpp), as Subsurface draws it.
	std::vector<int> t, depth, ceiling, dc_ceiling, ppo2, setpoint, cylinder, temperature;
	bool has_ceiling = false, has_temperature = false, has_setpoint = false;
	// Two separate layers (task 2026-12-20-635, replacing the dcceiling / calcceiling preferences of
	// 15 November 2026): « Déco », the stop the dive computer required (its deco stop while in deco,
	// as Subsurface for desktop draws it with DiveReportedCeiling), and « Plafond calculé », the
	// ceiling the core computes with the app's gradient factors, always given when it is not zero.
	bool dc_deco_data = false, has_dc_ceiling = false;
	// What the computer recorded at each point (task 635): no-deco limit, time to surface, its stop
	// depth and time, the in-deco flag and the CNS. Only the logged values: the ones the core may
	// compute go to the *_calc fields of plot_data, never read here. -1 where unknown.
	std::vector<int> ndl, tts, stop_depth, stop_time, in_deco, cns;
	bool has_ndl = false, has_tts = false, has_stop = false, has_cns = false;
	constexpr int max_profile_deco = 7200;
	// Tissue loading, 16 compartments per entry, flattened (see "tissues" below).
	std::vector<int> tissues;
	// Cylinder pressures over time (task 2026-12-21-636, the « Pression » layer): one series per cylinder
	// whose pressure the computer logged in its samples (a transmitter, or a computer that logs it), as
	// Subsurface draws it: the reading, else the core's interpolation between readings; outside the time the cylinder is
	// breathed (where the core has no value), the readings joined by straight lines; 0 where none.
	// A cylinder with only its start and end pressures (no samples, or fewer than three readings, as
	// populate_secondary_sensor_data() tells a real sensor apart) has no series.
	std::vector<std::vector<int>> cylinder_pressure;
	std::vector<bool> has_cylinder_pressure;
	// The rebreather's O₂ cells (task 2026-12-21-638, the « Cellules O₂ » layer): one series per cell the computer logged
	// (divecomputer.no_o2sensors), in ppO₂ mbar as the samples store them (libdivecomputer converts the millivolts with
	// the calibration), as Subsurface draws its per-sensor traces: a reading holds until the next one (fill_o2_values()
	// carries it forward, ccr_po2_loop); 0 before a cell's first reading. Only CCR dives and pSCR dives with cells, as
	// populate_plot_entries() copies them; a cell that never reported has no series.
	std::vector<std::vector<int>> o2_sensor;
	std::vector<bool> has_o2_sensor;
	if (dc) {
		// A plan is not a dive done: it does not load the tissues of this one.
		internal::HiddenPlans hidden_plans;
		struct plot_info pi = create_plot_info_new(d, dc, nullptr);
		// Each cylinder's readings (time, mbar), in sample order.
		std::vector<std::vector<std::pair<int, int>>> readings(pi.nr_cylinders);
		for (const auto &sample: dc->samples)
			for (int k = 0; k < MAX_SENSORS; ++k) {
				int c = sample.sensor[k];
				if (sample.pressure[k].mbar > 0 && c >= 0 && c < pi.nr_cylinders)
					readings[c].emplace_back(sample.time.seconds, sample.pressure[k].mbar);
			}
		cylinder_pressure.assign(pi.nr_cylinders, {});
		has_cylinder_pressure.assign(pi.nr_cylinders, false);
		for (int c = 0; c < pi.nr_cylinders; ++c) {
			const auto &r = readings[c];
			if (r.size() < 3)
				continue;
			has_cylinder_pressure[c] = true;
			cylinder_pressure[c].reserve(pi.nr);
			size_t k = 0;
			for (int idx = 0; idx < pi.nr; ++idx) {
				int v = get_plot_pressure(pi, idx, c);
				// The core's plot data holds a cylinder's pressure only while it is breathed; a transmitter also reads
				// it before and after (a stage carried full): there, the readings, joined by straight lines. The core
				// drops a reading equal to the one before (simplify_dc_pressures), so the last one holds to the end.
				int sec = pi.entry[idx].sec;
				if (!v && sec >= r.front().first) {
					while (k + 1 < r.size() && r[k + 1].first < sec)
						++k;
					const auto &a = r[k];
					const auto &b = k + 1 < r.size() ? r[k + 1] : r[k];
					v = b.first > a.first && sec <= b.first ? a.second + (int)((long long)(b.second - a.second) * (sec - a.first) / (b.first - a.first)) : a.second;
				}
				cylinder_pressure[c].push_back(v);
			}
		}
		int cells = (dc->divemode == CCR || dc->divemode == PSCR) ? std::min<int>(dc->no_o2sensors, MAX_O2_SENSORS) : 0;
		o2_sensor.assign(cells, {});
		has_o2_sensor.assign(cells, false);
		for (int c = 0; c < cells; ++c)
			o2_sensor[c].reserve(pi.nr);
		for (const auto &e: pi.entry) {
			for (int c = 0; c < cells; ++c) {
				int v = std::max(0, e.o2sensor[c].mbar);
				o2_sensor[c].push_back(v);
				has_o2_sensor[c] = has_o2_sensor[c] || v > 0;
			}
			t.push_back(e.sec);
			depth.push_back(e.depth.mm);
			ceiling.push_back(e.ceiling.mm);
			int reported = e.in_deco && e.stopdepth.mm ? std::min(e.stopdepth.mm, e.depth.mm) : 0;
			dc_ceiling.push_back(reported);
			has_dc_ceiling = has_dc_ceiling || reported > 0;
			dc_deco_data = dc_deco_data || e.ndl > 0 || e.in_deco || e.stopdepth.mm > 0;
			// 7200 s (profile.cpp's MAX_PROFILE_DECO, private to it) is the core's « plenty of time »,
			// not a value the computer logged.
			bool ndl_logged = e.ndl >= 0 && e.ndl < max_profile_deco;
			ndl.push_back(ndl_logged ? e.ndl : -1);
			has_ndl = has_ndl || ndl_logged;
			tts.push_back(e.tts > 0 ? e.tts : -1);
			has_tts = has_tts || e.tts > 0;
			stop_depth.push_back(e.stopdepth.mm > 0 ? e.stopdepth.mm : 0);
			stop_time.push_back(e.stoptime > 0 ? e.stoptime : 0);
			has_stop = has_stop || e.stopdepth.mm > 0;
			in_deco.push_back(e.in_deco ? 1 : 0);
			cns.push_back(e.cns > 0 ? e.cns : -1);
			has_cns = has_cns || e.cns > 0;
			ppo2.push_back(static_cast<int>(e.pressures.o2 * 1000.0 + 0.5));
			// The setpoint the computer logged in the sample (rebreather dives only, as
			// populate_plot_entries() reads it); 0 where none.
			setpoint.push_back(e.o2setpoint.mbar);
			has_setpoint = has_setpoint || e.o2setpoint.mbar > 0;
			cylinder.push_back(e.ruler_cylinder);
			// Water temperature as the profile carries it (populate_plot_entries
			// fills the gaps with the last value), in mK; 0 when unknown.
			temperature.push_back(e.temperature);
			for (int p: e.percentages)
				tissues.push_back(p);
			has_ceiling = has_ceiling || e.ceiling.mm > 0;
			has_temperature = has_temperature || e.temperature > 0;
		}
	}
	json += ",\"samples\":{\"timeSeconds\":";
	append_json_array(json, t);
	json += ",\"depthMm\":";
	append_json_array(json, depth);
	json += ",\"cylinder\":";
	append_json_array(json, cylinder);
	json += ",\"decoStopMm\":";
	if (has_dc_ceiling)
		append_json_array(json, dc_ceiling);
	else
		json += "null";
	json += ",\"calcCeilingMm\":";
	if (has_ceiling)
		append_json_array(json, ceiling);
	else
		json += "null";
	auto optional = [&json](const char *name, bool has, const std::vector<int> &values) {
		json += ",\"";
		json += name;
		json += "\":";
		if (has)
			append_json_array(json, values);
		else
			json += "null";
	};
	optional("ndlSeconds", has_ndl, ndl);
	optional("ttsSeconds", has_tts, tts);
	optional("stopDepthMm", has_stop, stop_depth);
	optional("stopSeconds", has_stop, stop_time);
	optional("inDeco", dc_deco_data && std::find(in_deco.begin(), in_deco.end(), 1) != in_deco.end(), in_deco);
	optional("cnsPercent", has_cns, cns);
	json += ",\"ppo2Mbar\":";
	append_json_array(json, ppo2);
	json += ",\"setpointMbar\":";
	if (has_setpoint)
		append_json_array(json, setpoint);
	else
		json += "null";
	// One entry per cylinder of the dive, in its order: the series, or null for a cylinder without one;
	// null as a whole when no cylinder has one.
	json += ",\"cylinderPressureMbar\":";
	if (std::find(has_cylinder_pressure.begin(), has_cylinder_pressure.end(), true) == has_cylinder_pressure.end()) {
		json += "null";
	} else {
		json += '[';
		for (size_t c = 0; c < cylinder_pressure.size(); ++c) {
			if (c)
				json += ',';
			if (has_cylinder_pressure[c])
				append_json_array(json, cylinder_pressure[c]);
			else
				json += "null";
		}
		json += ']';
	}
	// One entry per O₂ cell, in its order: the series, or null for a cell that never reported; null as a whole when no
	// cell did (open circuit, a hand-entered dive, a rebreather without cell readings).
	json += ",\"o2SensorMbar\":";
	if (std::find(has_o2_sensor.begin(), has_o2_sensor.end(), true) == has_o2_sensor.end()) {
		json += "null";
	} else {
		json += '[';
		for (size_t c = 0; c < o2_sensor.size(); ++c) {
			if (c)
				json += ',';
			if (has_o2_sensor[c])
				append_json_array(json, o2_sensor[c]);
			else
				json += "null";
		}
		json += ']';
	}
	json += ",\"temperatureMk\":";
	if (has_temperature)
		append_json_array(json, temperature);
	else
		json += "null";
	// Per-compartment loading in percent (profile.cpp: 50 at ambient pressure,
	// 100 at the M-value limit with the gradient factors), as one flat array,
	// 16 values per sample, in the order of the other arrays: the value of
	// compartment c at sample i is tissues[16 * i + c]. One flat array keeps
	// the JSON small (about 3 bytes per value, so ~35 KB for 2 hours at 10 s).
	json += ",\"tissues\":";
	if (tissues.empty())
		json += "null";
	else
		append_json_array(json, tissues);
	json += '}';
}

int get_dive(int id, std::string &json, std::string &error)
{
	// Not const: the core's get_gas_used() takes a mutable dive (it does not change it).
	struct dive *d = divelog.dives.get_by_uniq_id(id);
	if (!d) {
		error = "Dive not found";
		return -1;
	}
	const struct divecomputer *dc = d->get_dc(0);

	json = "{\"id\":" + std::to_string(d->id);
	json += ",\"number\":" + std::to_string(d->number);
	json += ",\"benthicId\":";
	append_json_string(json, internal::benthic_id_of(*d));
	json += ",\"date\":";
	append_json_string(json, iso_date(d->when));
	json += ",\"site\":";
	append_json_string(json, site_name(*d));
	json += ",\"siteCoordinates\":";
	if (d->dive_site && has_location(&d->dive_site->location))
		json += "{\"latUdeg\":" + std::to_string(d->dive_site->location.lat.udeg) +
			",\"lonUdeg\":" + std::to_string(d->dive_site->location.lon.udeg) + '}';
	else
		json += "null";
	// Location of the site from its taxonomy (GeoNames), as stored; empty when unknown.
	json += ",\"siteLocation\":{\"city\":";
	std::string city;
	if (d->dive_site) {
		city = taxonomy_get_value(d->dive_site->taxonomy, TC_LOCALNAME);
		if (city.empty())
			city = taxonomy_get_value(d->dive_site->taxonomy, TC_ADMIN_L3);
	}
	append_json_string(json, city);
	json += ",\"region\":";
	append_json_string(json, d->dive_site ? taxonomy_get_value(d->dive_site->taxonomy, TC_ADMIN_L1) : std::string());
	json += ",\"country\":";
	append_json_string(json, d->dive_site ? taxonomy_get_country(d->dive_site->taxonomy) : std::string());
	json += '}';
	json += ",\"maxDepthMm\":" + std::to_string(d->maxdepth.mm);
	json += ",\"meanDepthMm\":" + std::to_string(d->meandepth.mm);
	json += ",\"durationSeconds\":" + std::to_string(d->duration.seconds);
	json += ",\"waterTempMk\":" + std::to_string(d->watertemp.mkelvin);
	json += ",\"airTempMk\":" + std::to_string(d->airtemp.mkelvin);
	json += ",\"sacMlMin\":" + std::to_string(d->sac);
	json += ",\"cns\":" + std::to_string(d->maxcns);
	json += ",\"otu\":" + std::to_string(d->otu);
	json += ",\"rating\":" + std::to_string(d->rating);
	json += ",\"visibility\":" + std::to_string(d->visibility);
	// The other conditions, 0 to 5 stars as in Subsurface (0: not filled in).
	json += ",\"conditions\":{\"wavesize\":" + std::to_string(d->wavesize);
	json += ",\"current\":" + std::to_string(d->current);
	json += ",\"surge\":" + std::to_string(d->surge);
	json += ",\"chill\":" + std::to_string(d->chill) + '}';
	// The dive's salinity as the core works it out (the diver's choice, else the computer's);
	// the water type is named from it in JavaScript (waterTypeOf, plugins/benthic-core/core-api.js).
	json += ",\"salinity\":" + std::to_string(d->get_salinity());
	// Surface pressure as stored, as dive::get_surface_pressure() picks it,
	// but 0 instead of its default of one atmosphere when nothing is stored.
	{
		int mbar = d->dcs.empty() || is_dc_manually_added_dive(&d->dcs[0]) ? d->surface_pressure.mbar
									      : d->dcs[0].surface_pressure.mbar;
		if (!mbar)
			mbar = d->surface_pressure.mbar;
		json += ",\"surfacePressureMbar\":" + std::to_string(mbar > 0 ? mbar : 0);
	}
	// For the editor: the water type chosen by the diver (EditWaterTypeUser,
	// 0: none), the "invalid" mark (read only: Benthic ignores it), and whether the dive was entered by hand
	// (duration and depth editable, as TabDiveNotes).
	json += ",\"userSalinity\":" + std::to_string(d->user_salinity);
	json += ",\"invalid\":";
	json += d->invalid ? "true" : "false";
	json += ",\"manual\":";
	json += !d->dcs.empty() && is_dc_manually_added_dive(&d->dcs[0]) ? "true" : "false";
	json += ",\"pictures\":" + std::to_string(d->pictures.size());
	json += ",\"diveComputers\":[";
	for (size_t i = 0; i < d->dcs.size(); i++) {
		if (i)
			json += ',';
		json += "{\"model\":";
		append_json_string(json, d->dcs[i].model);
		json += ",\"nickname\":";
		append_json_string(json, get_dc_nickname(&d->dcs[i]));
		json += ",\"divemode\":";
		append_json_string(json, divemode_text[d->dcs[i].divemode]);
		// The serial number names the computer in « Ordinateurs du carnet » (its nickname is kept
		// per model and serial number): the dive's computers sheet opens it (task 2026-11-14-144).
		json += ",\"serial\":";
		append_json_string(json, d->dcs[i].serial);
		// What the computer itself recorded, for the profile's computer selector (task 2026-12-21-641): its deepest point,
		// its duration, and when it started after the principal one (each computer's samples count from its own start,
		// dc.when, as Subsurface keeps them when it merges two dives; negative when it started first).
		json += ",\"maxDepthMm\":" + std::to_string(d->dcs[i].maxdepth.mm);
		json += ",\"durationSeconds\":" + std::to_string(d->dcs[i].duration.seconds);
		json += ",\"startSeconds\":" + std::to_string(static_cast<long long>(d->dcs[i].when - d->dcs[0].when));
		// The name : value pairs the computer or the source software stored (firmware, battery, deco model…),
		// in their order, for « Données de l'ordinateur » and « Déco de l'ordinateur » (task 2026-12-20-634).
		// Benthic's own keys (plan, title, id) are left out: they are not the computer's.
		json += ",\"extraData\":[";
		bool first_pair = true;
		for (const extra_data &e: d->dcs[i].extra_data) {
			if (e.key == internal::PLAN_KEY || e.key == internal::TITLE_KEY || e.key == internal::ID_KEY ||
			    e.key == internal::LEGACY_PLAN_KEY || e.key == internal::LEGACY_TITLE_KEY)
				continue;
			if (!first_pair)
				json += ',';
			first_pair = false;
			json += '[';
			append_json_string(json, e.key);
			json += ',';
			append_json_string(json, e.value);
			json += ']';
		}
		json += ']';
		json += '}';
	}
	json += ']';
	json += ",\"divemode\":";
	append_json_string(json, dc ? divemode_text[dc->divemode] : "OC");
	json += ",\"computer\":";
	append_json_string(json, dc ? dc->model : std::string());
	json += ",\"computers\":" + std::to_string(d->dcs.size());
	json += ",\"buddies\":";
	append_names(json, d->buddy);
	json += ",\"guides\":";
	append_names(json, d->diveguide);
	json += ",\"suit\":";
	append_json_string(json, d->suit);
	json += ",\"tags\":[";
	for (size_t i = 0; i < d->tags.size(); i++) {
		if (i)
			json += ',';
		append_json_string(json, d->tags[i]->name);
	}
	json += "],\"notes\":";
	append_json_string(json, d->notes);
	append_trip(json, *d);

	json += ",\"weights\":[";
	for (size_t i = 0; i < d->weightsystems.size(); i++) {
		const weightsystem_t &w = d->weightsystems[i];
		if (i)
			json += ',';
		json += "{\"grams\":" + std::to_string(w.weight.grams) + ",\"description\":";
		append_json_string(json, w.description);
		json += '}';
	}
	json += ']';

	// Gas used per cylinder, computed by the core from the start and end
	// pressures with gas compressibility (statistics.cpp).
	std::vector<volume_t> gas_used = get_gas_used(d);
	// Per cylinder, the mean depth and the time it was breathed (dive.cpp), for its SAC as
	// Subsurface's Information tab works it out (TabDiveInformation::updateProfile).
	const std::vector<dive::depth_duration> per_cylinder = dc ? d->per_cylinder_mean_depth_and_duration(0) : std::vector<dive::depth_duration>();
	json += ",\"cylinders\":[";
	for (size_t i = 0; i < d->cylinders.size(); i++) {
		const cylinder_t &c = d->cylinders[i];
		if (i)
			json += ',';
		json += "{\"description\":";
		append_json_string(json, c.type.description);
		json += ",\"sizeMl\":" + std::to_string(c.type.size.mliter);
		json += ",\"workingPressureMbar\":" + std::to_string(c.type.workingpressure.mbar);
		json += ",\"startMbar\":" + std::to_string(c.start.mbar ? c.start.mbar : c.sample_start.mbar);
		json += ",\"endMbar\":" + std::to_string(c.end.mbar ? c.end.mbar : c.sample_end.mbar);
		json += ",\"o2Permille\":" + std::to_string(c.gasmix.o2.permille);
		json += ",\"hePermille\":" + std::to_string(c.gasmix.he.permille);
		json += ",\"gas\":";
		append_json_string(json, c.gasmix.name());
		json += ",\"use\":";
		// A use the core could not read (cylinderuse_from_text gives -1 for an unknown word) is named as its default.
		{
			const int use = static_cast<int>(c.cylinder_use);
			append_json_string(json, use >= 0 && use < static_cast<int>(NUM_GAS_USE) ? cylinderuse_text[use] : cylinderuse_text[OC_GAS]);
		}
		json += ",\"used\":";
		json += d->is_cylinder_used(static_cast<int>(i)) ? "true" : "false";
		json += ",\"gasUsedMl\":" + std::to_string(i < gas_used.size() ? gas_used[i].mliter : 0);
		{
			int sac_ml = 0;
			if (i < gas_used.size() && gas_used[i].mliter && i < per_cylinder.size() && per_cylinder[i].duration.seconds > 0)
				sac_ml = static_cast<int>(lrint(gas_used[i].mliter / (d->depth_to_atm(per_cylinder[i].depth) * per_cylinder[i].duration.seconds / 60)));
			json += ",\"sacMlMin\":" + std::to_string(sac_ml);
		}
		// Depth of the first switch to this cylinder during the dive, from the
		// core's get_depth_at_time(); 0 when there is none after the start.
		int switch_mm = 0;
		if (dc) {
			for (const auto &ev: dc->events) {
				if (ev.is_gaschange() && ev.time.seconds > 0 && d->get_cylinder_index(ev, *dc) == static_cast<int>(i)) {
					switch_mm = get_depth_at_time(dc, ev.time.seconds);
					break;
				}
			}
		}
		json += ",\"switchDepthMm\":" + std::to_string(switch_mm);
		// The gas switch depth as stored (cylinder_t::depth), and whether the
		// profile uses the cylinder (cannot be removed, as RemoveCylinder).
		json += ",\"depthMm\":" + std::to_string(c.depth.mm);
		json += ",\"protected\":";
		json += d->is_cylinder_prot(static_cast<int>(i)) ? "true" : "false";
		json += '}';
	}
	json += ']';

	append_profile(json, d, dc);
	// The other computers of the dive (task 2026-12-21-641, the profile's computer selector and its « Autres ordinateurs » layer):
	// one entry per computer, in diveComputers' order, null for the principal (its profile is the one above).
	json += ",\"computerProfiles\":[";
	for (size_t i = 0; i < d->dcs.size(); i++) {
		if (i)
			json += ',';
		if (!i) {
			json += "null";
			continue;
		}
		json += '{';
		std::string profile;
		append_profile(profile, d, &d->dcs[i]);
		// append_profile() starts with a comma.
		json.append(profile, 1, std::string::npos);
		json += '}';
	}
	json += ']';
	json += '}';
	return 0;
}

int dive_columns(std::string &json)
{
	json = "[";
	bool first = true;
	// The same dives as dives_json(), in the same order.
	for (const auto &d: divelog.dives) {
		if (internal::is_plan_only(*d))
			continue;
		if (!first)
			json += ',';
		first = false;
		const struct divecomputer *dc = d->get_dc(0);
		json += "{\"id\":" + std::to_string(d->id);
		json += ",\"waterTempMk\":" + std::to_string(d->watertemp.mkelvin);
		json += ",\"airTempMk\":" + std::to_string(d->airtemp.mkelvin);
		json += ",\"meanDepthMm\":" + std::to_string(d->meandepth.mm);
		json += ",\"sacMlMin\":" + std::to_string(d->sac);
		json += ",\"rating\":" + std::to_string(d->rating);
		json += ",\"buddies\":";
		append_names(json, d->buddy);
		json += ",\"guides\":";
		append_names(json, d->diveguide);
		json += ",\"computer\":";
		append_json_string(json, dc ? dc->model : std::string());
		json += ",\"suit\":";
		append_json_string(json, d->suit);
		json += ",\"gases\":[";
		std::vector<std::string> gases;
		for (size_t i = 0; i < d->cylinders.size(); i++) {
			if (!d->is_cylinder_used(static_cast<int>(i)))
				continue;
			std::string name = d->cylinders[i].gasmix.name();
			if (std::find(gases.begin(), gases.end(), name) != gases.end())
				continue;
			if (!gases.empty())
				json += ',';
			gases.push_back(name);
			append_json_string(json, name);
		}
		json += "],\"tags\":[";
		for (size_t i = 0; i < d->tags.size(); i++) {
			if (i)
				json += ',';
			append_json_string(json, d->tags[i]->name);
		}
		json += "],\"divemode\":";
		append_json_string(json, dc ? divemode_text[dc->divemode] : "OC");
		json += ",\"country\":";
		append_json_string(json, d->dive_site ? taxonomy_get_country(d->dive_site->taxonomy) : std::string());
		json += '}';
	}
	json += ']';
	return 0;
}

int list_dives(const std::string &log, std::string &json, std::string &error)
{
	loaded_cloud_url.clear();
	if (load(log, error))
		return -1;
	apply_log_prefs();
	divelog.process_loaded_dives();
	json = dives_json();
	return 0;
}

int set_ca_file(const std::string &path)
{
	benthic_https_set_ca_file(path);
#ifdef __APPLE__
	// libgit2 uses the system's Secure Transport there: it has no certificate file to set.
	return 0;
#else
	return git_libgit2_opts(GIT_OPT_SET_SSL_CERT_LOCATIONS, path.c_str(), nullptr) < 0 ? -1 : 0;
#endif
}

// Own git repository (git_configure): the log address, without credentials,
// and the host it is on.
static bool git_mode_on = false;
static bool git_any_scheme = false;
static std::string git_host;

static std::string cloud_host()
{
	if (git_mode_on)
		return git_host;
	size_t host_start = prefs.cloud_base_url.find("://");
	host_start = host_start == std::string::npos ? 0 : host_start + 3;
	std::string host = prefs.cloud_base_url.substr(host_start);
	if (!host.empty() && host.back() == '/')
		host.pop_back();
	return host;
}

// The object returned by the cloud functions; `dives` false for "unchanged".
static std::string cloud_json(const std::string &head, bool synced, const std::string &offline_reason, bool dives)
{
	std::string json = "{\"server\":";
	append_json_string(json, cloud_host());
	json += ",\"head\":";
	append_json_string(json, head);
	json += ",\"synced\":";
	json += synced ? "true" : "false";
	json += ",\"offlineReason\":";
	append_json_string(json, offline_reason);
	json += ",\"unchanged\":";
	json += dives ? "false" : "true";
	if (dives)
		json += ",\"dives\":" + dives_json();
	json += '}';
	return json;
}

// Durations of the last cloud_branch_status() steps, in ms, for cloud_probe.
static long probe_connect_ms = 0, probe_list_ms = 0;

// Log address set by the last successful cloud_configure().
static std::string configured_url;

int cloud_list_cached_dives(std::string &json, std::string &error)
{
	json.clear();
	if (configured_url.empty()) {
		error = "Cloud account not configured";
		return -1;
	}
	const std::string url = configured_url;
	struct git_info info;
	if (!is_git_repository(url.c_str(), &info) || !log_exists(info.localdir))
		return 1;
	bool was_local_only = git_local_only;
	git_local_only = true;
	int ret = load(url, error);
	git_local_only = was_local_only;
	if (ret) {
		loaded_cloud_url.clear();
		return -1;
	}
	loaded_cloud_url = url;
	apply_log_prefs();
	divelog.process_loaded_dives();
	json = cloud_json(loaded_git_commit, false, std::string(), true);
	return 0;
}

// --- The previous version's cloud cache ---
// The alpha kept its Subsurface-cloud logbook as a git cache under $HOME/.subsurface/cloudstorage/<hash>. These
// two functions read it as a local repository, "<folder>[<branch>]" (transport RT_LOCAL: libgit2 opens the
// folder and the core reads the branch; no remote, no fetch, no credentials). Nothing is ever written there.

static std::string alpha_cache_root()
{
	const char *home = getenv("HOME");
	if (!home || !*home)
		return std::string();
	return (std::filesystem::path(home) / ".subsurface" / "cloudstorage").string();
}

// The branch the cache's HEAD names, else its first local branch. Empty when there is none, or when the
// name cannot be written in the "<folder>[<branch>]" form.
static std::string alpha_cache_branch(const std::string &folder)
{
	git_repository *repo = nullptr;
	if (git_repository_open(&repo, folder.c_str()))
		return std::string();
	std::string branch;
	git_reference *head = nullptr;
	if (!git_repository_head(&head, repo)) {
		if (git_reference_is_branch(head)) {
			const char *name = nullptr;
			if (!git_branch_name(&name, head) && name)
				branch = name;
		}
		git_reference_free(head);
	}
	if (branch.empty()) {
		git_branch_iterator *it = nullptr;
		if (!git_branch_iterator_new(&it, repo, GIT_BRANCH_LOCAL)) {
			git_reference *ref = nullptr;
			git_branch_t type;
			if (!git_branch_next(&ref, &type, it)) {
				const char *name = nullptr;
				if (!git_branch_name(&name, ref) && name)
					branch = name;
				git_reference_free(ref);
			}
			git_branch_iterator_free(it);
		}
	}
	git_repository_free(repo);
	if (branch.find('[') != std::string::npos || branch.find(']') != std::string::npos)
		return std::string();
	return branch;
}

static bool alpha_cache_valid_id(const std::string &id)
{
	return !id.empty() && id != "." && id != ".." && id.find_first_of("/\\") == std::string::npos;
}

int alpha_cache_list(std::string &json)
{
	namespace fs = std::filesystem;
	json = "[";
	const std::string root = alpha_cache_root();
	std::error_code ec;
	if (root.empty() || !fs::is_directory(root, ec)) {
		json += ']';
		return 0;
	}
	std::vector<std::string> ids;
	for (fs::directory_iterator it(root, ec), end; !ec && it != end; it.increment(ec)) {
		std::error_code dir_ec;
		if (it->is_directory(dir_ec))
			ids.push_back(it->path().filename().string());
	}
	std::sort(ids.begin(), ids.end());
	bool first = true;
	for (const std::string &id : ids) {
		if (!alpha_cache_valid_id(id))
			continue;
		const std::string folder = (fs::path(root) / id).string();
		const std::string branch = alpha_cache_branch(folder);
		if (branch.empty())
			continue;
		// Size and last change: every file of the folder, the repository's own included.
		long long bytes = 0;
		long long modified = 0;
		std::error_code walk_ec;
		for (fs::recursive_directory_iterator it(folder, fs::directory_options::skip_permission_denied, walk_ec), end;
		     !walk_ec && it != end; it.increment(walk_ec)) {
			std::error_code file_ec;
			if (!it->is_regular_file(file_ec))
				continue;
			struct stat st;
			if (stat(it->path().string().c_str(), &st))
				continue;
			bytes += static_cast<long long>(st.st_size);
			if (static_cast<long long>(st.st_mtime) > modified)
				modified = static_cast<long long>(st.st_mtime);
		}
		std::string error;
		int dives = count_dives(folder + "[" + branch + "]", error);
		if (!first)
			json += ',';
		first = false;
		json += "{\"id\":";
		append_json_string(json, id);
		json += ",\"branch\":";
		append_json_string(json, branch);
		json += ",\"bytes\":" + std::to_string(bytes);
		json += ",\"modified\":" + std::to_string(modified);
		json += ",\"dives\":" + std::to_string(dives < 0 ? 0 : dives) + '}';
	}
	json += ']';
	return 0;
}

int alpha_cache_open(const std::string &id, std::string &json, std::string &error)
{
	json.clear();
	if (!alpha_cache_valid_id(id)) {
		error = "Invalid cache folder";
		return -1;
	}
	const std::string folder = (std::filesystem::path(alpha_cache_root()) / id).string();
	const std::string branch = alpha_cache_branch(folder);
	if (branch.empty()) {
		error = "No logbook in this cache";
		return -1;
	}
	loaded_cloud_url.clear();
	if (load(folder + "[" + branch + "]", error))
		return -1;
	// Read-only: the loaded log has no address, so no edit or save can reach the cache.
	current_log_path.clear();
	divelog.process_loaded_dives();
	json = dives_json();
	return 0;
}

int cloud_list_dives(const std::string &email, const std::string &password, std::string &json, std::string &error)
{
	std::string url, head;
	bool exists = false;
	if (git_mode_on) {
		// Own git repository: configured by git_configure(), nothing to set.
		url = configured_url;
		if (url.empty()) {
			error = "Repository not configured";
			return -1;
		}
	} else if (cloud_configure(email, password, url)) {
		error = "Incomplete cloud credentials";
		return -1;
	}
	bool offline = false;
	std::string probe_error;
	if (cloud_branch_status(url, exists, head, probe_error)) {
		// Server unreachable: read the local copy, if there is one, without
		// syncing (like Subsurface when offline).
		struct git_info info;
		if (!is_git_repository(url.c_str(), &info) || !log_exists(info.localdir)) {
			error = probe_error;
			return -1;
		}
		offline = true;
	} else if (!exists) {
		// The core would create the branch by pushing an empty commit: stop here.
		error = "No dive log on the server for this account";
		return -1;
	} else if (loaded_cloud_url == url && !loaded_git_commit.empty() && loaded_git_commit == head) {
		// What is loaded is the server's head: nothing to fetch or read again.
		json = cloud_json(head, true, std::string(), false);
		return 0;
	}
	bool was_local_only = git_local_only;
	if (offline)
		git_local_only = true;
	int ret = load(url, error);
	git_local_only = was_local_only;
	if (ret) {
		loaded_cloud_url.clear();
		return -1;
	}
	loaded_cloud_url = url;
	apply_log_prefs();
	divelog.process_loaded_dives();
	json = cloud_json(head, !offline && git_remote_sync_successful, offline ? probe_error : std::string(), true);
	return 0;
}

int cloud_configure(const std::string &email, const std::string &password, std::string &url)
{
	git_mode_on = false;
	prefs.cloud_storage_email = email;
	prefs.cloud_storage_password = password;
	configured_url.clear();
	auto cloud_url = getCloudURL();
	if (!cloud_url)
		return -1;
	url = configured_url = *cloud_url;
	return 0;
}

int cloud_sign_out(bool delete_copy, std::string &error)
{
	const std::string url = configured_url;
	if (delete_copy && !url.empty()) {
		struct git_info info;
		if (is_git_repository(url.c_str(), &info) && log_exists(info.localdir)) {
			// Never delete a copy that holds changes the server does not have.
			if (internal::pending_for(url) > 0) {
				error = "PENDING_CHANGES";
				return -1;
			}
			std::error_code ec;
			internal::remove_tree(info.localdir, ec);
			if (ec) {
				error = "DELETE_FAILED: " + ec.message();
				return -1;
			}
		}
	}
	// Close the log and forget the account.
	divelog.clear();
	internal::file_autogroup = false;
	fingerprints.clear();
	loaded_git_commit.clear();
	current_log_path.clear();
	loaded_cloud_url.clear();
	configured_url.clear();
	git_mode_on = false;
	git_host.clear();
	internal::on_log_loaded();
	prefs.cloud_storage_email.clear();
	prefs.cloud_storage_email_encoded.clear();
	prefs.cloud_storage_password.clear();
	return 0;
}

int keep_open_log(const std::string &log, std::string &error)
{
	if (log.find('[') == std::string::npos) {
		error = "NOT_GIT";
		return -1;
	}
	if (log_exists(log.substr(0, log.find('[')))) {
		error = "KEEP_TARGET_EXISTS";
		return -1;
	}
	if (git_create_local_repo(log) || save_as(log, error)) {
		error = "KEEP_FAILED: " + error;
		return -1;
	}
	return 0;
}

// Port of CloudStorageAuthenticate::deleteAccount() (core/cloudstorage.cpp):
// POST "email password" as text/plain to cloud_base_url + "/delete-account",
// the same URL as Subsurface (the base ends with "/", hence "//").
// Unlike Subsurface, the reply is read. The server's replies are not
// documented: the account counts as deleted only on HTTP 200 with a reply
// that says so; to be checked on the test account and adjusted.
static bool reply_confirms_deletion(int status, const std::string &reply)
{
	if (status != 200)
		return false;
	std::string text = reply;
	for (char &c: text)
		c = static_cast<char>(tolower(static_cast<unsigned char>(c)));
	return text.find("delet") != std::string::npos && text.find("error") == std::string::npos &&
	       text.find("fail") == std::string::npos && text.find("not ") == std::string::npos;
}

int cloud_delete_account(const std::string &password, const std::string &keep_dives_in, std::string &json,
			 std::string &error)
{
	const std::string url = configured_url;
	if (url.empty() || prefs.cloud_storage_email.empty()) {
		error = "NO_ACCOUNT";
		return -1;
	}
	// The password typed again must be the account's: no request otherwise.
	if (password != prefs.cloud_storage_password) {
		error = "WRONG_PASSWORD";
		return -1;
	}
	// Unsent changes are synced first by the app; never delete with some left.
	if (internal::pending_for(url) > 0) {
		error = "PENDING_CHANGES";
		return -1;
	}
	// Keep the dives first, in a new log without account, before anything is deleted.
	if (!keep_dives_in.empty()) {
		std::string repo = keep_dives_in.substr(0, keep_dives_in.find('['));
		if (log_exists(repo)) {
			error = "KEEP_TARGET_EXISTS";
			return -1;
		}
		if (git_create_local_repo(keep_dives_in) || save_as(keep_dives_in, error)) {
			error = "KEEP_FAILED: " + error;
			return -1;
		}
	}

	int status = 0;
	std::string reply;
	std::string payload = prefs.cloud_storage_email + " " + password;
	if (benthic_https_post(prefs.cloud_base_url + "/delete-account", subsurface_user_agent(), "text/xml, text/plain",
				 "text/plain", payload, 20, status, reply)) {
		error = "NETWORK";
		return -1;
	}
	bool deleted = reply_confirms_deletion(status, reply);
	json = "{\"deleted\":";
	json += deleted ? "true" : "false";
	json += ",\"status\":" + std::to_string(status) + ",\"reply\":";
	append_json_string(json, reply);
	json += '}';
	if (deleted) {
		// The account is gone: its local copy has no use any more.
		struct git_info info;
		if (is_git_repository(url.c_str(), &info)) {
			std::error_code ec;
			internal::remove_tree(info.localdir, ec);
		}
		std::string ignored;
		cloud_sign_out(false, ignored);
	}
	return 0;
}

int cloud_probe(std::string &json, std::string &error)
{
	const std::string url = configured_url;
	if (url.empty()) {
		error = "Cloud account not configured";
		return -1;
	}
	bool exists = false;
	std::string head;
	if (cloud_branch_status(url, exists, head, error))
		return -1;
	json = "{\"exists\":";
	json += exists ? "true" : "false";
	json += ",\"head\":";
	append_json_string(json, head);
	json += ",\"connectMs\":" + std::to_string(probe_connect_ms);
	json += ",\"listMs\":" + std::to_string(probe_list_ms);
	json += '}';
	return 0;
}

int cloud_create_log(const std::string &import_path, std::string &json, std::string &error)
{
	const std::string url = configured_url;
	if (url.empty() || prefs.cloud_storage_email.empty()) {
		error = "NO_ACCOUNT";
		return -1;
	}
	if (!internal::cloud_writes_allowed_for(prefs.cloud_storage_email)) {
		error = "WRITE_LOCKED";
		return -1;
	}
	struct git_info info;
	if (!is_git_repository(url.c_str(), &info)) {
		error = "Invalid dive log address";
		return -1;
	}
	std::error_code ec;
	if (std::filesystem::exists(info.localdir, ec)) {
		error = "LOCAL_COPY_EXISTS";
		return -1;
	}
	// Never create the branch unless the server says, now, that it is missing.
	bool exists = false;
	std::string head, probe_error;
	if (cloud_branch_status(url, exists, head, probe_error)) {
		error = "NETWORK: " + probe_error;
		return -1;
	}
	if (exists) {
		error = "LOG_EXISTS";
		return -1;
	}
	// The file is read before anything is written.
	struct divelog imported;
	if (!import_path.empty() && internal::read_import_file(import_path, imported)) {
		error = "IMPORT_FAILED";
		return -1;
	}
	const size_t count = imported.dives.size();

	// No local cache: the core clones, finds no branch and creates it with an
	// empty commit pushed to the server (create_and_push_remote).
	bool was_local_only = git_local_only;
	git_local_only = false;
	int ret = load(url, error);
	git_local_only = was_local_only;
	if (ret) {
		loaded_cloud_url.clear();
		error = "CREATE_FAILED: " + error;
		return -1;
	}
	loaded_cloud_url = url;
	apply_log_prefs();
	divelog.process_loaded_dives();
	bool synced = git_remote_sync_successful;
	if (count > 0) {
		// As QMLManager::importCacheRepo(): add the dives read, then save and sync.
		divelog.add_imported_dives(imported, import_flags::merge_all_trips);
		divelog.process_loaded_dives();
		if (save_as(url, error)) {
			error = "SAVE_FAILED: " + error;
			return -1;
		}
		std::string status;
		if (sync(status, error)) {
			// Saved on this device: the next sync sends it.
			synced = false;
			error.clear();
		} else {
			synced = status.find("\"stopped\"") == std::string::npos && status.find("\"offline\"") == std::string::npos;
		}
	}
	json = cloud_json(loaded_git_commit, synced, std::string(), true);
	json.pop_back();
	json += ",\"imported\":" + std::to_string(count) + '}';
	return 0;
}

// A single attempt: a wrong password must not be retried.
static int probe_credentials(git_credential **out, const char *, const char *, unsigned int, void *payload)
{
	int *attempts = static_cast<int *>(payload);
	if ((*attempts)++ > 0)
		return GIT_EUSER;
	return git_credential_userpass_plaintext_new(out, prefs.cloud_storage_email_encoded.c_str(),
						     prefs.cloud_storage_password.c_str());
}

static long ms_since(const std::chrono::steady_clock::time_point &start)
{
	return static_cast<long>(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - start).count());
}

// The last libgit2 error came from a server that answered (an HTTP status or
// reply libgit2 cannot use), not from a server that could not be reached (name,
// connection, TLS, timeout). The app then never says the server is unreachable.
static bool server_answered()
{
	const git_error *e = git_error_last();
	return e && e->klass == GIT_ERROR_HTTP &&
	       (strstr(e->message, "status code") || strstr(e->message, "content-type") || strstr(e->message, "redirect"));
}

int cloud_branch_status(const std::string &url, bool &exists, std::string &head, std::string &error)
{
	exists = false;
	head.clear();
	size_t open = url.rfind('[');
	if (open == std::string::npos || url.back() != ']') {
		error = "Invalid dive log address";
		return -1;
	}
	std::string remote_url = url.substr(0, open);
	std::string branch_ref = "refs/heads/" + url.substr(open + 1, url.size() - open - 2);

	git_remote *remote = nullptr;
	if (git_remote_create_detached(&remote, remote_url.c_str())) {
		error = git_error_last() ? git_error_last()->message : "git_remote_create_detached";
		return -1;
	}
	int attempts = 0;
	git_remote_callbacks callbacks = GIT_REMOTE_CALLBACKS_INIT;
	callbacks.credentials = probe_credentials;
	callbacks.payload = &attempts;
	// No certificate_check: libgit2 applies its normal validation.
	auto start = std::chrono::steady_clock::now();
	int ret = git_remote_connect(remote, GIT_DIRECTION_FETCH, &callbacks, nullptr, nullptr);
	probe_connect_ms = ms_since(start);
	probe_list_ms = 0;
	if (ret == 0) {
		const git_remote_head **heads = nullptr;
		size_t count = 0;
		start = std::chrono::steady_clock::now();
		ret = git_remote_ls(&heads, &count, remote);
		probe_list_ms = ms_since(start);
		for (size_t i = 0; ret == 0 && i < count; i++) {
			if (branch_ref == heads[i]->name) {
				char sha[41];
				git_oid_tostr(sha, sizeof(sha), &heads[i]->oid);
				head = sha;
				exists = true;
			}
		}
		git_remote_disconnect(remote);
	}
	if (ret) {
		// "AUTH" tells the app the server answered and refused (spec, "Sync failures").
		const char *message = git_error_last() ? git_error_last()->message : "";
		if (attempts > 1 || strstr(message, "401") || strstr(message, "403") || strstr(message, "authentication"))
			error = "AUTH: Credentials rejected by the server";
		else if (server_answered())
			error = std::string("SERVER: ") + message;
		else
			error = *message ? message : "Cannot connect";
	}
	git_remote_free(remote);
	return ret ? -1 : 0;
}

// --- Own git repository instead of the cloud --------------------------------

bool git_mode()
{
	return git_mode_on;
}

void set_git_any_scheme_for_tests(bool allowed)
{
	git_any_scheme = allowed;
}

// "https://host/path" (a trailing slash is dropped) and its host. Nothing that
// could carry credentials or confuse Subsurface's "url[branch]" syntax.
static bool normalise_git_url(const std::string &in, std::string &out, std::string &host)
{
	size_t first = in.find_first_not_of(" \t\r\n");
	size_t last = in.find_last_not_of(" \t\r\n");
	if (first == std::string::npos)
		return false;
	std::string url = in.substr(first, last - first + 1);
	size_t scheme_len = 0;
	if (url.compare(0, 8, "https://") == 0) {
		scheme_len = 8;
	} else if (git_any_scheme) {
		size_t pos = url.find("://");
		if (pos == std::string::npos || pos == 0)
			return false;
		scheme_len = pos + 3;
	} else {
		return false;
	}
	for (unsigned char c: url) {
		if (c <= 0x20 || c == 0x7f || c == '@' || c == '[' || c == ']' || c == '?' || c == '#' || c == '\\')
			return false;
	}
	while (!url.empty() && url.back() == '/')
		url.pop_back();
	size_t slash = url.find('/', scheme_len);
	if (slash == std::string::npos || slash == scheme_len || slash + 1 >= url.size())
		return false;
	host = url.substr(scheme_len, slash - scheme_len);
	for (unsigned char c: host) {
		if (!isalnum(c) && c != '.' && c != '-' && c != ':')
			return false;
	}
	out = url;
	return true;
}

static bool valid_git_username(const std::string &name)
{
	if (name.empty() || name.size() > 100)
		return false;
	for (unsigned char c: name) {
		if (!isalnum(c) && c != '.' && c != '_' && c != '-')
			return false;
	}
	return true;
}

static bool valid_git_token(const std::string &token)
{
	if (token.empty() || token.size() > 1000)
		return false;
	for (unsigned char c: token) {
		if (c <= 0x20 || c >= 0x7f)
			return false;
	}
	return true;
}

static bool valid_git_branch(const std::string &branch)
{
	if (branch.empty() || branch.size() > 200 || branch[0] == '-' || branch[0] == '/' || branch.back() == '/' ||
	    branch.back() == '.' || branch.find("..") != std::string::npos || branch.find("//") != std::string::npos)
		return false;
	for (unsigned char c: branch) {
		if (c <= 0x20 || c == 0x7f || c == '[' || c == ']' || c == '~' || c == '^' || c == ':' || c == '?' ||
		    c == '*' || c == '\\')
			return false;
	}
	return true;
}

namespace {

// What libgit2's credential callback needs for one question to a server. The
// token only lives here for the time of the question.
struct CheckAuth {
	std::string user, token;
	int calls = 0;
};

// One attempt: a refused token must not be retried.
int check_credentials(git_credential **out, const char *, const char *, unsigned int allowed, void *payload)
{
	CheckAuth *auth = static_cast<CheckAuth *>(payload);
	if (auth->calls++ > 0 || auth->token.empty() || !(allowed & GIT_CREDENTIAL_USERPASS_PLAINTEXT))
		return GIT_EUSER;
	return git_credential_userpass_plaintext_new(out, auth->user.c_str(), auth->token.c_str());
}

struct CheckResult {
	std::string status; // see git_check()
	std::vector<std::string> branches;
	size_t refs = 0; // every advertised reference under refs/ (branches, tags, others)
	bool empty = false;
};

// The git_check() question. Anonymous: the fetch advertisement (`git
// ls-remote`). With a token: the push advertisement (receive-pack), which
// asks for credentials even on a public repository and refuses a token that
// may not write; nothing is sent.
void check_remote(const std::string &url, const std::string &username, const std::string &token, CheckResult &result)
{
	result = CheckResult();
	CheckAuth auth{ username, token };
	git_remote *remote = nullptr;
	if (git_remote_create_detached(&remote, url.c_str())) {
		result.status = "none";
		return;
	}
	git_remote_callbacks callbacks = GIT_REMOTE_CALLBACKS_INIT;
	callbacks.credentials = check_credentials;
	callbacks.payload = &auth;
	// No certificate_check: libgit2 applies its normal validation.
	int ret = git_remote_connect(remote, token.empty() ? GIT_DIRECTION_FETCH : GIT_DIRECTION_PUSH, &callbacks, nullptr,
				     nullptr);
	if (ret == 0) {
		const git_remote_head **heads = nullptr;
		size_t count = 0;
		ret = git_remote_ls(&heads, &count, remote);
		bool any_ref = false;
		for (size_t i = 0; ret == 0 && i < count; i++) {
			const std::string name = heads[i]->name;
			if (name.compare(0, 5, "refs/") != 0)
				continue;
			any_ref = true;
			result.refs++;
			if (name.compare(0, 11, "refs/heads/") == 0)
				result.branches.push_back(name.substr(11));
		}
		result.empty = ret == 0 && !any_ref;
		git_remote_disconnect(remote);
	}
	if (ret == 0) {
		result.status = token.empty() ? "public" : "ok";
	} else if (auth.calls > 0) {
		// The server asked for credentials (and refused them, with a token).
		result.status = token.empty() ? "auth" : "denied";
	} else {
		const char *message = git_error_last() ? git_error_last()->message : "";
		if (!token.empty() && (strstr(message, "401") || strstr(message, "403")))
			result.status = "denied";
		else
			result.status = server_answered() ? "server" : "none";
	}
	git_remote_free(remote);
}

} // namespace

int git_check(const std::string &url, const std::string &username, const std::string &token, std::string &json,
	      std::string &error)
{
	std::string clean, host;
	if (!normalise_git_url(url, clean, host)) {
		error = "BAD_ADDRESS";
		return -1;
	}
	if (!token.empty() && (!valid_git_token(token) || !valid_git_username(username))) {
		error = "BAD_CREDENTIALS";
		return -1;
	}
	CheckResult result;
	check_remote(clean, username, token, result);
	json = "{\"status\":";
	append_json_string(json, result.status);
	json += ",\"empty\":";
	json += result.empty ? "true" : "false";
	json += ",\"branches\":[";
	for (size_t i = 0; i < result.branches.size(); i++) {
		if (i)
			json += ',';
		append_json_string(json, result.branches[i]);
	}
	json += "]}";
	return 0;
}

int git_configure(const std::string &url, const std::string &username, const std::string &token,
		  const std::string &branch, std::string &address, std::string &error)
{
	std::string clean, host;
	if (!normalise_git_url(url, clean, host)) {
		error = "BAD_ADDRESS";
		return -1;
	}
	if (!valid_git_username(username) || !valid_git_token(token)) {
		error = "BAD_CREDENTIALS";
		return -1;
	}
	if (!valid_git_branch(branch)) {
		error = "BAD_BRANCH";
		return -1;
	}
	// Another repository or another account: nothing of the previous one stays.
	prefs.cloud_storage_email.clear();
	prefs.cloud_storage_email_encoded = username;
	prefs.cloud_storage_password = token;
	git_mode_on = true;
	git_host = host;
	address = configured_url = clean + "[" + branch + "]";
	return 0;
}

int git_create_log(std::string &json, std::string &error)
{
	const std::string url = configured_url;
	if (!git_mode_on || url.empty()) {
		error = "NO_REPOSITORY";
		return -1;
	}
	struct git_info info;
	if (!is_git_repository(url.c_str(), &info)) {
		error = "BAD_ADDRESS";
		return -1;
	}
	std::error_code ec;
	const bool local_copy = std::filesystem::exists(info.localdir, ec);
	// Never create anything unless the server says, now, that it holds no
	// reference at all (a push of the first branch cannot overwrite anything),
	// apart from Benthic's own branch `benthic` (docs/architecture.md, section
	// 11): a sign-in writes the account key there before the first logbook is
	// made, and pushing a new log branch cannot touch it. Any other reference
	// still refuses.
	CheckResult state;
	check_remote(url.substr(0, url.rfind('[')), prefs.cloud_storage_email_encoded, prefs.cloud_storage_password, state);
	if (state.status != "ok") {
		error = state.status == "denied" ? "DENIED" : state.status == "server" ? "SERVER_ERROR" : "NETWORK";
		return -1;
	}
	if (!state.empty) {
		const std::string branch = url.substr(url.rfind('[') + 1, url.size() - url.rfind('[') - 2);
		bool has_branch = false, other = state.refs != state.branches.size() || branch == "benthic";
		for (const std::string &b: state.branches) {
			has_branch = has_branch || b == branch;
			other = other || b != "benthic";
		}
		if (has_branch || other) {
			error = has_branch ? "LOG_EXISTS" : "NOT_EMPTY";
			return -1;
		}
	}
	// A local copy of a repository the server now holds without its log
	// branch (empty, or with Benthic's branch alone) is stale: it
	// belongs to a repository that was deleted and made again at the same
	// address (a Benthic account deleted, then created again with the same
	// e-mail address, gets the same repository). Opening it would push its old
	// history into the new repository; it is moved aside, never deleted, next
	// to the other local copies (the core's cloud cache directory), as
	// "<localdir>.stale-<UTC time>". It may hold the only copy of the deleted
	// account's dives, so nothing removes it afterwards (the app's data being
	// cleared or the app uninstalled does).
	if (local_copy) {
		const std::time_t now = std::time(nullptr);
		char stamp[32];
		std::strftime(stamp, sizeof(stamp), "%Y%m%dT%H%M%SZ", std::gmtime(&now));
		const std::string aside = info.localdir + ".stale-" + stamp;
		std::filesystem::rename(info.localdir, aside, ec);
		if (ec) {
			error = "LOCAL_COPY_EXISTS: the stale local copy could not be moved aside: " + ec.message();
			return -1;
		}
	}
	// No local copy: the core clones, finds no branch and creates it with an
	// empty commit pushed to the server (create_and_push_remote).
	bool was_local_only = git_local_only;
	git_local_only = false;
	int ret = load(url, error);
	git_local_only = was_local_only;
	bool created = false;
	std::string head, probe_error;
	if (!ret && cloud_branch_status(url, created, head, probe_error) == 0 && created) {
		loaded_cloud_url = url;
		apply_log_prefs();
		divelog.process_loaded_dives();
		json = cloud_json(loaded_git_commit, git_remote_sync_successful, std::string(), true);
		return 0;
	}
	// Nothing reached the server: the copy made here is of no use.
	loaded_cloud_url.clear();
	if (!ret) {
		divelog.clear();
		current_log_path.clear();
		internal::on_log_loaded();
	}
	internal::remove_tree(info.localdir, ec);
	error = "CREATE_FAILED: " + (ret ? error : probe_error);
	return -1;
}

void set_xslt_dir(const std::string &dir)
{
	benthic_compat::xslt_dir = dir.empty() || dir.back() == '/' ? dir : dir + "/";
}

int export_dives(const std::vector<int> &ids, const std::string &format, bool anonymize, const std::string &path,
		 std::string &error)
{
	const char *stylesheet = format == "uddf" ? "uddf-export.xslt"
			       : format == "csv" ? "xml2summarycsv.xslt"
			       : format == "csvProfiles" ? "xml2detailscsv.xslt" : nullptr;
	if ((format != "ssrf" && !stylesheet) || path.empty() || ids.empty()) {
		error = "BAD_REQUEST";
		return -1;
	}
	for (int id: ids) {
		if (!divelog.dives.get_by_uniq_id(id)) {
			error = "NOT_FOUND";
			return -1;
		}
	}
	// The export dialog's "Selected dives": the listed dives are the core's
	// selection for the time of the export, then the selection is put back.
	std::vector<std::pair<dive *, bool>> saved;
	for (auto &d: divelog.dives) {
		saved.push_back({ d.get(), d->selected });
		d->selected = false;
	}
	for (int id: ids)
		divelog.dives.get_by_uniq_id(id)->selected = true;
	int ret = 0;
	if (!stylesheet) {
		if (save_dives_logic(path.c_str(), true, anonymize))
			ret = -1, error = "EXPORT_FAILED: ssrf";
	} else {
		// DiveLogExportDialog's units: 0 metric, 1 imperial.
		int units = prefs.units.length == units::FEET ? 1 : 0;
		auto [rc, message] = export_dives_xslt(path.c_str(), true, units, stylesheet, anonymize);
		if (rc)
			ret = -1, error = "EXPORT_FAILED: " + message;
	}
	for (auto &[d, selected]: saved)
		d->selected = selected;
	return ret;
}

namespace {
// A streaming SHA-256 (FIPS 180-4), for the manifest of the full export: the file is hashed while it is deflated.
struct Sha256 {
	uint32_t h[8] = { 0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19 };
	unsigned char block[64];
	size_t filled = 0;
	uint64_t total = 0;
	static uint32_t rotr(uint32_t x, int n) { return (x >> n) | (x << (32 - n)); }
	void compress(const unsigned char *b)
	{
		static const uint32_t K[64] = {
			0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
			0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
			0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
			0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
			0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
			0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
			0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
			0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2 };
		uint32_t w[64];
		for (int i = 0; i < 16; i++)
			w[i] = (uint32_t)b[4 * i] << 24 | (uint32_t)b[4 * i + 1] << 16 | (uint32_t)b[4 * i + 2] << 8 | b[4 * i + 3];
		for (int i = 16; i < 64; i++) {
			uint32_t s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
			uint32_t s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
			w[i] = w[i - 16] + s0 + w[i - 7] + s1;
		}
		uint32_t a = h[0], b1 = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
		for (int i = 0; i < 64; i++) {
			uint32_t t1 = hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i];
			uint32_t t2 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b1) ^ (a & c) ^ (b1 & c));
			hh = g; g = f; f = e; e = d + t1; d = c; c = b1; b1 = a; a = t1 + t2;
		}
		h[0] += a; h[1] += b1; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
	}
	void update(const unsigned char *p, size_t n)
	{
		total += n;
		while (n) {
			if (!filled && n >= 64) {
				compress(p);
				p += 64;
				n -= 64;
				continue;
			}
			size_t take = std::min(n, 64 - filled);
			memcpy(block + filled, p, take);
			filled += take;
			p += take;
			n -= take;
			if (filled == 64) {
				compress(block);
				filled = 0;
			}
		}
	}
	std::string hex()
	{
		uint64_t bits = total * 8;
		unsigned char pad[72] = { 0x80 };
		size_t padLen = (filled < 56 ? 56 : 120) - filled;
		for (int i = 0; i < 8; i++)
			pad[padLen + i] = (unsigned char)(bits >> (56 - 8 * i));
		update(pad, padLen + 8);
		char out[65];
		for (int i = 0; i < 8; i++)
			snprintf(out + 8 * i, 9, "%08x", h[i]);
		return out;
	}
};
}

int deflate_file(const std::string &path, std::string &json, std::string &error)
{
	FILE *in = fopen(path.c_str(), "rb");
	if (!in) {
		error = "NOT_FOUND";
		return -1;
	}
	const std::string tmp = path + ".z";
	FILE *out = fopen(tmp.c_str(), "wb");
	if (!out) {
		fclose(in);
		error = "FAILED: cannot write " + tmp;
		return -1;
	}
	z_stream zs = {};
	// windowBits -15: a raw DEFLATE stream, as ZIP method 8 holds it.
	if (deflateInit2(&zs, 6, Z_DEFLATED, -15, 8, Z_DEFAULT_STRATEGY) != Z_OK) {
		fclose(in);
		fclose(out);
		std::remove(tmp.c_str());
		error = "FAILED: deflateInit";
		return -1;
	}
	std::vector<unsigned char> inBuf(256 * 1024), outBuf(256 * 1024);
	Sha256 sha;
	uLong crc = crc32(0L, Z_NULL, 0);
	uint64_t size = 0, csize = 0;
	bool ok = true, last = false;
	while (ok && !last) {
		size_t n = fread(inBuf.data(), 1, inBuf.size(), in);
		if (n < inBuf.size()) {
			if (ferror(in)) {
				ok = false;
				break;
			}
			last = true;
		}
		size += n;
		crc = crc32(crc, inBuf.data(), (uInt)n);
		sha.update(inBuf.data(), n);
		zs.next_in = inBuf.data();
		zs.avail_in = (uInt)n;
		do {
			zs.next_out = outBuf.data();
			zs.avail_out = (uInt)outBuf.size();
			if (deflate(&zs, last ? Z_FINISH : Z_NO_FLUSH) == Z_STREAM_ERROR) {
				ok = false;
				break;
			}
			size_t have = outBuf.size() - zs.avail_out;
			if (have && fwrite(outBuf.data(), 1, have, out) != have) {
				ok = false;
				break;
			}
			csize += have;
		} while (zs.avail_out == 0);
	}
	deflateEnd(&zs);
	fclose(in);
	if (fclose(out) != 0)
		ok = false;
	if (ok) {
		std::error_code ec;
		std::filesystem::rename(tmp, path, ec);
		ok = !ec;
	}
	if (!ok) {
		std::remove(tmp.c_str());
		error = "FAILED: deflate";
		return -1;
	}
	json = "{\"size\":" + std::to_string(size) + ",\"compressedSize\":" + std::to_string(csize) +
	       ",\"crc32\":" + std::to_string((uint32_t)crc) + ",\"sha256\":\"" + sha.hex() + "\"}";
	return 0;
}

int save_logbook_file(const std::string &path, std::string &error)
{
	if (path.empty()) {
		error = "BAD_REQUEST";
		return -1;
	}
	// File > Save As in Subsurface's main window: save_dives() writes the whole
	// log (every dive, site, trip reached by a dive, the settings, the filter
	// presets), not the selected dives only.
	internal::KeepFileAutogroup keep_autogroup;
	if (save_dives(path.c_str())) {
		error = "SAVE_FAILED";
		return -1;
	}
	return 0;
}

// --- History of the logbook (task 2026-11-19-290) -----------------------------------------------------------------
// The commits of the logbook's own local repository are its versions (bgit.h, bgit_history_*). The repository is the
// one the core keeps for the configured logbook; reading it needs neither the network nor a loaded log.

static std::string version_folder(const std::string &localdir)
{
	return localdir + ".versions";
}

static void forget_versions(const std::string &localdir)
{
	std::error_code ec;
	internal::remove_tree(version_folder(localdir), ec);
}

int history_call(const std::string &action, const std::vector<std::string> &args, std::string &json, std::string &error)
{
	json.clear();
	if (configured_url.empty()) {
		error = "NO_REPOSITORY";
		return -1;
	}
	struct git_info info;
	if (!is_git_repository(configured_url.c_str(), &info) || !log_exists(info.localdir)) {
		error = "NO_REPOSITORY";
		return -1;
	}
	const std::string dir = info.localdir, branch = info.branch;
	auto arg = [&](size_t i) { return i < args.size() ? args[i] : std::string(); };
	if (action == "info") {
		int rc = bgit_head(dir, branch, json, error);
		if (rc)
			return rc;
		json.insert(json.size() - 1, ",\"branch\":\"" + branch + "\"");
		return 0;
	}
	if (action == "log")
		return bgit_history_log(dir, branch, atoi(arg(0).c_str()), atoi(arg(1).empty() ? "50" : arg(1).c_str()), arg(2) == "1",
					 json, error);
	if (action == "adopt") {
		// The device's own logbook from before the account: its commits join the history (bgit_history_adopt).
		return bgit_history_adopt(dir, arg(0), arg(1).empty() ? "main" : arg(1), json, error);
	}
	if (action == "stats")
		return bgit_history_stats(dir, args, json, error);
	if (action == "diff")
		return bgit_history_diff(dir, arg(0), arg(1), json, error);
	if (action == "read")
		return bgit_history_read(dir, arg(0), arg(1), json, error);
	if (action == "files")
		return bgit_history_files(dir, arg(0), arg(1), json, error);
	if (action == "restore") {
		// A restore is a new commit on the logbook's branch; the log in memory is then read again from it.
		std::vector<std::string> paths(args.size() > 2 ? args.begin() + 2 : args.end(), args.end());
		std::string message = arg(1).empty() ? "Restore an earlier version" : arg(1);
		if (bgit_history_restore(dir, branch, arg(0), paths, message, BgitAuthor(), json, error))
			return -1;
		std::string cached;
		if (cloud_list_cached_dives(cached, error) < 0)
			return -1;
		return 0;
	}
	if (action == "open") {
		// A version, read only: the objects stay in the logbook's repository, the log in memory gets no address, so
		// nothing can be saved or sent from it. "close" reads the logbook again.
		const std::string commit = arg(0);
		if (commit.size() != 40) {
			error = "UNKNOWN_COMMIT";
			return -1;
		}
		const std::string into = version_folder(dir) + "/" + commit.substr(0, 12);
		std::error_code ec;
		std::filesystem::create_directories(version_folder(dir), ec);
		std::string borrowed;
		if (bgit_history_borrow(dir, commit, into, borrowed, error))
			return -1;
		bool was_local_only = git_local_only;
		git_local_only = true;
		int ret = load(into + "[v]", error);
		git_local_only = was_local_only;
		loaded_cloud_url.clear();
		current_log_path.clear();
		if (ret)
			return -1;
		divelog.process_loaded_dives();
		json = dives_json();
		return 0;
	}
	if (action == "close") {
		int rc = cloud_list_cached_dives(json, error);
		forget_versions(dir);
		return rc < 0 ? -1 : 0;
	}
	error = "BAD_ACTION";
	return -1;
}

namespace internal {

int load(const std::string &path, std::string &error)
{
	return benthic::load(path, error);
}

const std::string &current_log()
{
	return current_log_path;
}

bool current_log_is_cloud()
{
	return !current_log_path.empty() && current_log_path == loaded_cloud_url;
}

int dive_json(int id, std::string &json, std::string &error)
{
	return get_dive(id, json, error);
}

std::string dives_json()
{
	return benthic::dives_json();
}

} // namespace internal

} // namespace benthic
