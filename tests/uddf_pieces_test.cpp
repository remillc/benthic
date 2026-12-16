// SPDX-License-Identifier: GPL-2.0
// A UDDF file read in pieces gives the log a whole read gives (core/libbenthic/edit.cpp,
// read_uddf_in_pieces).
//
// usage: uddf-pieces <uddf-file> <work-folder> [groups]   (groups 0: the whole file in pieces, timed)
//
// Cuts the first [groups] (default 12) repetition groups of <uddf-file> into a smaller UDDF, reads it whole
// and in pieces, saves both as .ssrf and compares the two files byte for byte. A third read with the
// pieces threshold above the file's size takes the whole path and must also match.
#include "core/libbenthic/benthic.h"
#include "core/libbenthic/internal.h"

#include "core/dive.h"
#include "core/divelog.h"
#include "core/file.h"

#include <git2.h>

#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <string>
#include <utility>
#include <vector>

// The progress the core reports while a file is read: (done, total) calls in order.
static std::vector<std::pair<int, int>> progress_calls;

static void record_progress(int done, int total)
{
	progress_calls.emplace_back(done, total);
}

static std::string slurp(const std::string &path)
{
	std::ifstream in(path, std::ios::binary);
	return std::string(std::istreambuf_iterator<char>(in), std::istreambuf_iterator<char>());
}

static std::string read_and_save(const std::string &in, const std::string &out, size_t min_bytes, size_t target)
{
	benthic::internal::set_uddf_chunking(min_bytes, target);
	divelog.clear();
	if (benthic::internal::read_import_file(in, divelog)) {
		fprintf(stderr, "cannot read %s\n", in.c_str());
		exit(1);
	}
	fprintf(stderr, "read %zu dives (min %zu, target %zu)\n", divelog.dives.size(), min_bytes, target);
	if (save_dives(out.c_str(), true)) {
		fprintf(stderr, "cannot save %s\n", out.c_str());
		exit(1);
	}
	return slurp(out);
}

int main(int argc, char **argv)
{
	if (argc < 3) {
		fprintf(stderr, "usage: %s <uddf-file> <work-folder> [groups]\n", argv[0]);
		return 2;
	}
	git_libgit2_init();
	const std::string dir = argv[2];
	size_t keep = argc > 3 ? static_cast<size_t>(atoi(argv[3])) : 12;
	if (keep == 0) {
		// The whole file in pieces only (the whole read takes minutes): the time and the dives.
		auto t0 = std::chrono::steady_clock::now();
		read_and_save(argv[1], dir + "/pieces.ssrf", 0, 256 * 1024);
		double s = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
		printf("pieces: %zu dives in %.1f s\n", divelog.dives.size(), s);
		return divelog.dives.empty() ? 1 : 0;
	}
	std::string text = slurp(argv[1]);
	size_t data = text.find("<profiledata>");
	size_t data_end = text.rfind("</profiledata>");
	if (data == std::string::npos || data_end == std::string::npos) {
		fprintf(stderr, "no profiledata in %s\n", argv[1]);
		return 2;
	}
	size_t cut = data;
	for (size_t i = 0; i < keep; i++) {
		size_t at = text.find("</repetitiongroup>", cut);
		if (at == std::string::npos || at > data_end)
			break;
		cut = at + 1;
	}
	size_t end_of_groups = text.find('>', cut) + 1;
	std::string small = text.substr(0, end_of_groups) + "\n  " + text.substr(data_end);
	const std::string file = dir + "/small.uddf";
	{
		std::ofstream out(file, std::ios::binary);
		out << small;
	}
	benthic::set_import_progress(record_progress);
	std::string whole = read_and_save(file, dir + "/whole.ssrf", size_t(1) << 40, 0);
	int failed = 0;
	if (!progress_calls.empty()) {
		printf("FAIL: a file read whole reported progress\n");
		failed++;
	} else {
		printf("PASS: a file read whole reports nothing\n");
	}
	std::string pieces = read_and_save(file, dir + "/pieces.ssrf", 0, 64 * 1024);
	{
		bool ok = progress_calls.size() >= 3 && progress_calls.front().first == 0;
		const int total = progress_calls.empty() ? 0 : progress_calls.front().second;
		for (size_t i = 0; ok && i < progress_calls.size(); i++)
			ok = progress_calls[i].first == static_cast<int>(i) && progress_calls[i].second == total;
		ok = ok && progress_calls.back().first == total && progress_calls.size() == static_cast<size_t>(total) + 1;
		printf("%s: pieces report 0..%d of %d\n", ok ? "PASS" : "FAIL", total, total);
		failed += ok ? 0 : 1;
	}
	benthic::set_import_progress(nullptr);
	std::string one = read_and_save(file, dir + "/one.ssrf", 0, size_t(1) << 40);
	if (whole.empty()) {
		printf("FAIL: nothing read\n");
		failed++;
	}
	if (whole != pieces) {
		printf("FAIL: pieces differ from the whole read (%zu and %zu bytes)\n", whole.size(), pieces.size());
		failed++;
	} else {
		printf("PASS: pieces == whole (%zu bytes)\n", whole.size());
	}
	if (whole != one) {
		printf("FAIL: one piece differs from the whole read\n");
		failed++;
	} else {
		printf("PASS: one piece == whole\n");
	}
	git_libgit2_shutdown();
	return failed ? 1 : 0;
}
