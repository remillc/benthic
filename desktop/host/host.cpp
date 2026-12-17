// SPDX-License-Identifier: GPL-2.0
// benthic-host: the desktop app's helper process around the C++ facade.
// It is the desktop twin of plugins/benthic-core/android/src/main/cpp/
// benthic_jni.cpp: one handler per NativeCore function, with the same names,
// the same arguments, the same results and the same errors. Electron's main
// process spawns it and talks to it over stdio (see desktop/bridge.cjs).
//
// Protocol: one JSON object per line, UTF-8.
//
//   stdin   {"id":7,"method":"editDive","args":{"id":12,"changes":"{...}"}}
//           args is a flat object: strings, integers, booleans, arrays of
//           strings or of integers, or null (read as absent).
//   stdout  {"id":7,"result":<value>}   the function's return as a JSON value:
//             a string stays a JSON string, even when it holds JSON; integers
//             and booleans are JSON numbers and booleans; a function that
//             returns nothing gives null
//           {"id":7,"error":"message"}  where the JNI function would throw
//           {"event":"syncProgress","data":{"message":"..."}}
//           Nothing else is ever written to stdout; logs go to stderr.
//
// A request without "id" gets no reply (btReply, btNotify).
//
// Threads. Requests run in order on one core thread (the core is not
// reentrant). The calls the facade allows off the core thread run at once on
// the reader thread (downloadCancel, btReply, btNotify, the dive computer name lookups, the USB models and USB HID devices, setCaFile,
// setXsltDir) or on a second, network thread (cloudProbe, gitCheck: they run
// while the core thread loads the log). The bgit* calls (git on the device, bgit.h) run in order on a third,
// git thread: a long clone blocks neither the core nor gitCheck; bgitCancel runs at once. stdout writes are serialised. When
// stdin closes, the requests already received finish, then the process exits.
#include "core/compat/bt_transport.h"
#include "core/libbenthic/bgit.h"
#include "core/libbenthic/benthic.h"
#include "desktop/host/json_value.h"

#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <functional>
#include <iostream>
#include <map>
#include <memory>
#include <mutex>
#include <sstream>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#else
#include <csignal>
#endif

using odhost::Json;
using odhost::json_string;

namespace {

// --- Output ------------------------------------------------------------------

std::mutex out_mutex;
bool out_broken = false;

void emit(const std::string &line)
{
	std::lock_guard<std::mutex> lock(out_mutex);
	if (out_broken)
		return;
	std::string text = line;
	text += '\n';
	if (fwrite(text.data(), 1, text.size(), stdout) != text.size() || fflush(stdout) != 0)
		out_broken = true; // the parent is gone: keep working, say nothing
}

void send_sync_progress(const char *message)
{
	emit(std::string("{\"event\":\"syncProgress\",\"data\":{\"message\":") + json_string(message ? message : "") + "}}");
}

void send_import_progress(int done, int total)
{
	emit("{\"event\":\"importProgress\",\"data\":{\"done\":" + std::to_string(done) + ",\"total\":" + std::to_string(total) + "}}");
}

// --- Arguments and results -----------------------------------------------------

struct HostError : std::runtime_error {
	using std::runtime_error::runtime_error;
};

[[noreturn]] void fail(const std::string &message)
{
	throw HostError(message);
}

// A result is the JSON text of the value to send back.
using Result = std::string;

Result S(const std::string &text)
{
	return json_string(text);
}
Result N(long long n)
{
	return std::to_string(n);
}
Result B(bool b)
{
	return b ? "true" : "false";
}
const Result NOTHING = "null";

// The flat arguments of a request. Absent or null reads as the JNI's empty
// value (an empty string, 0, false, an empty array), as the Kotlin plugin's
// orEmpty() and defaults do.
struct Args {
	const Json *obj = nullptr;

	const Json *get(const char *name) const
	{
		const Json *v = obj ? obj->find(name) : nullptr;
		return v && v->type != Json::Null ? v : nullptr;
	}
	std::string str(const char *name) const
	{
		const Json *v = get(name);
		return v && v->type == Json::String ? v->text : std::string();
	}
	long long num(const char *name, long long fallback = 0) const
	{
		const Json *v = get(name);
		return v && v->type == Json::Number ? v->integer : fallback;
	}
	int i32(const char *name, int fallback = 0) const { return static_cast<int>(num(name, fallback)); }
	bool flag(const char *name, bool fallback = false) const
	{
		const Json *v = get(name);
		return v && v->type == Json::Bool ? v->boolean : fallback;
	}
	std::vector<std::string> strs(const char *name) const
	{
		std::vector<std::string> out;
		const Json *v = get(name);
		if (v && v->type == Json::Array)
			for (const Json &item : v->items)
				out.push_back(item.type == Json::String ? item.text : std::string());
		return out;
	}
	std::vector<int> ints(const char *name) const
	{
		std::vector<int> out;
		const Json *v = get(name);
		if (v && v->type == Json::Array)
			for (const Json &item : v->items)
				out.push_back(static_cast<int>(item.type == Json::Number ? item.integer : 0));
		return out;
	}
	// Site identifiers are unsigned 32-bit numbers: they do not fit an int.
	std::vector<long long> longs(const char *name) const
	{
		std::vector<long long> out;
		const Json *v = get(name);
		if (v && v->type == Json::Array)
			for (const Json &item : v->items)
				out.push_back(item.type == Json::Number ? item.integer : 0);
		return out;
	}
};

// --- Ports of the JNI's helpers --------------------------------------------------

// A result {"<key>":…, "undo":…, "redo":…} (edit_result in benthic_jni.cpp).
Result edit_result(const std::string &dive_json)
{
	// A trip step gives the trip ({"tripId":...}), a dive step the dive.
	const char *key = dive_json.rfind("{\"tripId\"", 0) == 0 ? "trip"
			: dive_json.rfind("{\"uuid\"", 0) == 0 ? "site"
			: dive_json.rfind("{\"types\"", 0) == 0 ? "cylinderTypes"
			: dive_json.rfind("{\"weightTypes\"", 0) == 0 ? "weightTypes"
			: dive_json.rfind("{\"listChange\"", 0) == 0 ? "list"
			: dive_json.rfind("{\"presetList\"", 0) == 0 ? "presets" : "dive";
	std::string json = std::string("{\"") + key + "\":" + dive_json + ",\"undo\":" + json_string(benthic::undo_text());
	json += ",\"redo\":" + json_string(benthic::redo_text()) + "}";
	return S(json);
}

Result json_or_fail(int ret, const std::string &json, const std::string &error)
{
	if (ret)
		fail(error);
	return S(json);
}

// Five strings per rule: type, string mode, range mode, negate ("1" or "0"), data.
std::vector<benthic::filter_rule> rules_of(const std::vector<std::string> &flat)
{
	std::vector<benthic::filter_rule> rules;
	for (size_t i = 0; i + 4 < flat.size(); i += 5)
		rules.push_back({ flat[i], flat[i + 1], flat[i + 2], flat[i + 4], flat[i + 3] == "1" });
	return rules;
}

// --- Bluetooth for the download: Web Bluetooth in the window ---------------------------
//
// The desktop twin of JniBtTransport (benthic_jni.cpp) and of the Kotlin BluetoothTransport. The
// Bluetooth radio is driven by Chromium's Web Bluetooth in the window (plugins/benthic-core/
// web-bluetooth.js); what to do with the packets (service, characteristics, notifications, credits) stays
// in core/compat/bluetooth_compat.cpp, as on the phones. Each GATT operation goes out as an event
//   {"event":"btRequest","data":{"seq":N,"op":"connect"|"discover"|"writeDescriptor"|"write"|"read"|"close",...}}
// and blocks the core thread until the window answers with the request btReply {seq, ok, data, services,
// error} (read on the reader thread) or the timeout expires. Notifications come unasked as btNotify
// {characteristic, data} into a queue that ble_receive() serves with its timeout, as the Kotlin
// BluetoothTransport serves libdivecomputer's blocking reads; btNotify {disconnected: true} ends every wait.
// btNotify {pairing: true} says the system asks the diver for a pairing code (Windows and Linux): the request
// waiting does not time out until btNotify {pairing: false}, which gives it its whole time again.
// Bytes travel as lower-case hex. Bluetooth Classic is not available on the desktop (Web Bluetooth is LE only).
std::string to_hex(const benthic_compat::Bytes &bytes)
{
	static const char digits[] = "0123456789abcdef";
	std::string out;
	out.reserve(bytes.size() * 2);
	for (unsigned char c : bytes) {
		out += digits[c >> 4];
		out += digits[c & 15];
	}
	return out;
}

bool from_hex(const std::string &text, benthic_compat::Bytes &out)
{
	auto nibble = [](char c) {
		return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1;
	};
	if (text.size() % 2)
		return false;
	out.clear();
	out.reserve(text.size() / 2);
	for (size_t i = 0; i < text.size(); i += 2) {
		int hi = nibble(text[i]), lo = nibble(text[i + 1]);
		if (hi < 0 || lo < 0)
			return false;
		out.push_back(static_cast<unsigned char>(hi * 16 + lo));
	}
	return true;
}

class WindowBtTransport : public benthic_compat::BtTransport {
public:
	// A new download: nothing cancelled, nothing received.
	void reset()
	{
		std::lock_guard<std::mutex> lock(mutex);
		cancelled = false;
		disconnected = false;
		pairing = false;
		restart = false;
		received.clear();
		error.clear();
	}

	// Ends every wait at once (downloadCancel; the core is told by download_cancel()).
	void cancel()
	{
		{
			std::lock_guard<std::mutex> lock(mutex);
			cancelled = true;
			error = "cancelled";
		}
		wake.notify_all();
	}

	// btReply, on the reader thread. An answer to a request that gave up waiting is dropped.
	void on_reply(const Json &args)
	{
		const Json *seq = args.find("seq");
		if (!seq || seq->type != Json::Number)
			return;
		{
			std::lock_guard<std::mutex> lock(mutex);
			if (seq->integer != waiting)
				return;
			answer = Reply();
			const Json *v;
			answer.ok = (v = args.find("ok")) && v->type == Json::Bool && v->boolean;
			if ((v = args.find("data")) && v->type == Json::String && !from_hex(v->text, answer.data)) {
				answer.ok = false;
				answer.error = "bad hex in the answer";
			}
			if ((v = args.find("services")) && v->type == Json::String)
				answer.services = v->text;
			if ((v = args.find("error")) && v->type == Json::String && answer.error.empty())
				answer.error = v->text;
			answered = true;
		}
		wake.notify_all();
	}

	// btNotify, on the reader thread: a notification or an indication, or the end of the connection.
	void on_notify(const Json &args)
	{
		{
			std::lock_guard<std::mutex> lock(mutex);
			const Json *v = args.find("disconnected");
			const Json *p = args.find("pairing");
			if (p && p->type == Json::Bool) {
				// The diver is asked for a code: no timeout meanwhile; once answered, the request's time starts again.
				pairing = p->boolean;
				if (!pairing)
					restart = true;
			} else if (v && v->type == Json::Bool && v->boolean) {
				disconnected = true;
				if (error.empty())
					error = "disconnected";
			} else {
				const Json *c = args.find("characteristic"), *d = args.find("data");
				benthic_compat::Bytes bytes;
				if (!c || c->type != Json::String || c->text.size() != 36 || !d || d->type != Json::String ||
				    !from_hex(d->text, bytes))
					return;
				received.emplace_back(c->text, std::move(bytes));
			}
		}
		wake.notify_all();
	}

	bool ble_connect(const std::string &address, bool random_address, int timeout_ms) override
	{
		{
			std::lock_guard<std::mutex> lock(mutex);
			disconnected = false;
			received.clear();
			error.clear();
		}
		Reply r;
		return request("connect", ",\"address\":" + json_string(address) + ",\"random\":" + (random_address ? "true" : "false"),
			       timeout_ms, r) && r.ok;
	}

	// The window writes one line per item, as the Kotlin side: "S <uuid>", "C <uuid> <properties>", "D <uuid>".
	bool ble_discover(std::vector<benthic_compat::BleService> &services, int timeout_ms) override
	{
		Reply r;
		if (!request("discover", "", timeout_ms, r) || !r.ok)
			return false;
		std::istringstream lines(r.services);
		std::string kind, uuid;
		while (lines >> kind >> uuid) {
			if (kind == "S") {
				services.push_back({ uuid, {} });
			} else if (kind == "C" && !services.empty()) {
				unsigned props = 0;
				lines >> props;
				services.back().characteristics.push_back({ uuid, props, {} });
			} else if (kind == "D" && !services.empty() && !services.back().characteristics.empty()) {
				services.back().characteristics.back().descriptors.push_back(uuid);
			}
		}
		return true;
	}

	bool ble_write_descriptor(const std::string &service, const std::string &characteristic, const std::string &descriptor,
				  const benthic_compat::Bytes &value, int timeout_ms) override
	{
		Reply r;
		return request("writeDescriptor",
			       target(service, characteristic) + ",\"descriptor\":" + json_string(descriptor) + ",\"data\":\"" +
				       to_hex(value) + "\"",
			       timeout_ms, r) &&
		       r.ok;
	}

	bool ble_write(const std::string &service, const std::string &characteristic, const benthic_compat::Bytes &data,
		       bool with_response, int timeout_ms) override
	{
		Reply r;
		return request("write",
			       target(service, characteristic) + ",\"data\":\"" + to_hex(data) +
				       "\",\"withResponse\":" + (with_response ? "true" : "false"),
			       timeout_ms, r) &&
		       r.ok;
	}

	bool ble_read(const std::string &service, const std::string &characteristic, benthic_compat::Bytes &value,
		      int timeout_ms) override
	{
		Reply r;
		if (!request("read", target(service, characteristic), timeout_ms, r) || !r.ok)
			return false;
		value = r.data;
		return true;
	}

	int ble_receive(std::string &characteristic, benthic_compat::Bytes &data, int timeout_ms) override
	{
		std::unique_lock<std::mutex> lock(mutex);
		wake.wait_for(lock, std::chrono::milliseconds(timeout_ms > 0 ? timeout_ms : 0),
			      [this] { return !received.empty() || cancelled || disconnected; });
		// What arrived before a disconnection is still read, as on Android.
		if (!received.empty() && !cancelled) {
			characteristic = std::move(received.front().first);
			data = std::move(received.front().second);
			received.pop_front();
			return 1;
		}
		return cancelled || disconnected ? -1 : 0;
	}

	void ble_close() override
	{
		{
			std::lock_guard<std::mutex> lock(mutex);
			received.clear();
			if (cancelled) {
				// No wait: the window drops its connection when it sees the request.
				emit_request(++next_seq, "close", "", 0);
				return;
			}
		}
		Reply r;
		request("close", "", 3000, r);
	}

	bool rfcomm_connect(const std::string &, int) override
	{
		std::lock_guard<std::mutex> lock(mutex);
		error = "Bluetooth Classic is not available on the desktop";
		return false;
	}
	int rfcomm_read(unsigned char *, size_t, int) override { return -1; }
	int rfcomm_write(const unsigned char *, size_t) override { return -1; }
	size_t rfcomm_available() override { return 0; }
	void rfcomm_close() override {}

	std::string last_error() override
	{
		std::lock_guard<std::mutex> lock(mutex);
		return error;
	}

private:
	struct Reply {
		bool ok = false;
		benthic_compat::Bytes data;
		std::string services, error;
	};

	static std::string target(const std::string &service, const std::string &characteristic)
	{
		return ",\"service\":" + json_string(service) + ",\"characteristic\":" + json_string(characteristic);
	}

	static void emit_request(long long seq, const char *op, const std::string &fields, int timeout_ms)
	{
		emit("{\"event\":\"btRequest\",\"data\":{\"seq\":" + std::to_string(seq) + ",\"op\":\"" + op +
		     "\",\"timeoutMs\":" + std::to_string(timeout_ms) + fields + "}}");
	}

	// Sends one request and waits for its answer: false after the timeout (the window enforces it too; a
	// margin here covers the trip), on cancellation, or when the device disconnects (except for close).
	bool request(const char *op, const std::string &fields, int timeout_ms, Reply &out)
	{
		std::unique_lock<std::mutex> lock(mutex);
		if (cancelled)
			return false;
		long long seq = ++next_seq;
		waiting = seq;
		answered = false;
		bool closing = !strcmp(op, "close"), connecting = !strcmp(op, "connect");
		emit_request(seq, op, fields, timeout_ms);
		auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(timeout_ms + 2000);
		restart = false;
		bool done;
		for (;;) {
			done = wake.wait_until(lock, deadline, [&] {
				return answered || cancelled || (disconnected && !closing && !connecting) || restart;
			});
			// A pairing asked the diver for a code: the time runs again from its answer, and not while it waits.
			if (!answered && !cancelled && (restart || (!done && pairing))) {
				restart = false;
				deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(timeout_ms + 2000);
				continue;
			}
			done = answered || cancelled || (disconnected && !closing && !connecting);
			break;
		}
		waiting = 0;
		if (!answered) {
			if (error.empty())
				error = done ? (cancelled ? "cancelled" : "disconnected")
					     : std::string("no answer to ") + op + " within " + std::to_string(timeout_ms) + " ms";
			return false;
		}
		out = std::move(answer);
		if (!out.ok)
			error = out.error.empty() ? std::string(op) + " failed" : out.error;
		return true;
	}

	std::mutex mutex;
	std::condition_variable wake;
	bool cancelled = false;
	bool disconnected = false;
	bool pairing = false; // btNotify {pairing: true}: the diver is asked for a code
	bool restart = false; // btNotify {pairing: false}: the request waiting has its whole time again
	std::deque<std::pair<std::string, benthic_compat::Bytes>> received;
	std::string error;
	long long next_seq = 0;
	long long waiting = 0;
	bool answered = false;
	Reply answer;
};

WindowBtTransport &window_bt()
{
	static WindowBtTransport transport;
	return transport;
}

void send_download_progress(const std::string &json, void *)
{
	emit("{\"event\":\"downloadProgress\",\"data\":{\"json\":" + json_string(json) + "}}");
}

// --- The methods -------------------------------------------------------------------

enum class Lane { Core, Network, Git, Immediate };

struct Method {
	Lane lane;
	std::function<Result(const Args &)> run;
};

std::map<std::string, Method> &methods()
{
	static std::map<std::string, Method> table;
	return table;
}

void add(const char *name, Lane lane, std::function<Result(const Args &)> run)
{
	methods()[name] = { lane, std::move(run) };
}

void register_methods()
{
	using benthic::filter_rule;
	const Lane core = Lane::Core;

	// Host only: answers at once on the reader thread; checks that the process is alive.
	add("ping", Lane::Immediate, [](const Args &) { return S("pong"); });

	// Sets $HOME (libgit2 and the core look for their configuration under it), starts libgit2, and
	// turns the cloud log's progress messages on (the "syncProgress" events).
	add("init", core, [](const Args &a) {
		std::string home = a.str("home");
#ifdef _WIN32
		_putenv_s("HOME", home.c_str());
#else
		setenv("HOME", home.c_str(), 1);
#endif
		if (benthic::init())
			fail("Cannot initialize libgit2");
		benthic::set_sync_progress(send_sync_progress);
		benthic::set_import_progress(send_import_progress); // the "importProgress" events
		return NOTHING;
	});
	// `enabled` false stops the "syncProgress" events.
	add("setSyncListener", core, [](const Args &a) {
		benthic::set_sync_progress(a.flag("enabled", true) ? send_sync_progress : nullptr);
		return NOTHING;
	});

	add("logExists", core, [](const Args &a) { return B(benthic::log_exists(a.str("repo"))); });
	add("countDives", core, [](const Args &a) {
		std::string error;
		int count = benthic::count_dives(a.str("log"), error);
		if (count < 0)
			fail(error);
		return N(count);
	});
	add("importFile", core, [](const Args &a) {
		std::string error;
		int count = benthic::import_file(a.str("source"), a.str("repo"), error);
		if (count < 0)
			fail(error);
		return N(count);
	});
	// Allowed off the core thread (it sets a libgit2 option), like Android's setup thread.
	add("setCaFile", Lane::Immediate, [](const Args &a) {
		if (benthic::set_ca_file(a.str("path")))
			fail("Certificate authorities rejected by libgit2");
		return NOTHING;
	});
	add("setXsltDir", Lane::Immediate, [](const Args &a) {
		benthic::set_xslt_dir(a.str("dir"));
		return NOTHING;
	});

	// --- Cloud account ---
	add("cloudListDives", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::cloud_list_dives(a.str("email"), a.str("password"), json, error), json, error);
	});
	add("cloudConfigure", core, [](const Args &a) {
		std::string url;
		if (benthic::cloud_configure(a.str("email"), a.str("password"), url))
			fail("Incomplete cloud credentials");
		return NOTHING;
	});
	// Empty string: no local cache yet.
	add("cloudListCachedDives", core, [](const Args &) {
		std::string json, error;
		if (benthic::cloud_list_cached_dives(json, error) < 0)
			fail(error);
		return S(json);
	});
	// The previous version's cloud cache (read-only): the folders, or one opened (id).
	add("alphaCacheList", core, [](const Args &) {
		std::string json;
		benthic::alpha_cache_list(json);
		return S(json);
	});
	add("history", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::history_call(a.str("action"), a.strs("args"), json, error), json, error);
	});
	add("alphaCacheOpen", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::alpha_cache_open(a.str("id"), json, error), json, error);
	});
	add("cloudSignOut", core, [](const Args &a) {
		std::string error;
		if (benthic::cloud_sign_out(a.flag("deleteCopy"), error))
			fail(error);
		return NOTHING;
	});
	add("cloudDeleteAccount", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::cloud_delete_account(a.str("password"), a.str("keepDivesIn"), json, error), json, error);
	});
	add("cloudCreateAccount", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::cloud_create_account(a.str("email"), a.str("password"), json, error), json, error);
	});
	add("cloudVerifyPin", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::cloud_verify_pin(a.str("email"), a.str("password"), a.str("pin"), json, error), json, error);
	});
	add("cloudCreateLog", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::cloud_create_log(a.str("importPath"), json, error), json, error);
	});
	add("importCount", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::import_count(a.str("path"), json, error), json, error);
	});
	add("divelogsCheck", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::divelogs_check(a.str("user"), a.str("password"), json, error), json, error);
	});
	add("divelogsDownload", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::divelogs_download(a.str("user"), a.str("password"), a.str("ids"), a.str("outPath"), json,
							       error),
				    json, error);
	});
	add("setCloudTestEmail", core, [](const Args &a) {
		benthic::set_cloud_test_email(a.str("email"));
		return NOTHING;
	});
	add("pendingChanges", core, [](const Args &) {
		std::string json;
		benthic::pending_changes(json);
		return S(json);
	});
	// The one call allowed beside a load: network only.
	add("cloudProbe", Lane::Network, [](const Args &) {
		std::string json, error;
		if (benthic::cloud_probe(json, error))
			fail(error);
		return S(json);
	});

	// --- Git on the device (bgit.h): the working copies of the Benthic server's logbooks ---
	// `dir` is the absolute folder (the bridge maps the page's name onto it); `allowHttp` is set by the bridge in
	// development only. The token is only passed through. Progress goes out as "gitProgress" events.
	auto git_progress = [](const Args &) -> benthic::BgitProgress {
		return [](const char *phase, uint64_t done, uint64_t total) {
			emit(std::string("{\"event\":\"gitProgress\",\"data\":{\"phase\":") + json_string(phase) + ",\"done\":" +
			     std::to_string(done) + ",\"total\":" + std::to_string(total) + "}}");
		};
	};
	auto git_author = [](const Args &a) {
		benthic::BgitAuthor author;
		if (!a.str("authorName").empty() && !a.str("authorEmail").empty()) {
			author.name = a.str("authorName");
			author.email = a.str("authorEmail");
		}
		return author;
	};
	add("bgitClone", Lane::Git, [git_progress](const Args &a) {
		std::string json, error;
		benthic::bgit_allow_http(a.flag("allowHttp"));
		return json_or_fail(benthic::bgit_clone(a.str("url"), a.str("dir"), a.str("branch"),
							   { a.str("username"), a.str("token") }, git_progress(a), json, error),
				    json, error);
	});
	add("bgitPull", Lane::Git, [git_progress, git_author](const Args &a) {
		std::string json, error;
		benthic::bgit_allow_http(a.flag("allowHttp"));
		return json_or_fail(benthic::bgit_pull(a.str("dir"), a.str("branch"), { a.str("username"), a.str("token") },
							  git_author(a), git_progress(a), json, error),
				    json, error);
	});
	add("bgitCommit", Lane::Git, [git_author](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_commit(a.str("dir"), a.strs("paths"), a.str("message"), git_author(a),
							    a.str("mergeParent"), json, error),
				    json, error);
	});
	add("bgitPush", Lane::Git, [git_progress](const Args &a) {
		std::string json, error;
		benthic::bgit_allow_http(a.flag("allowHttp"));
		return json_or_fail(benthic::bgit_push(a.str("dir"), a.str("branch"), { a.str("username"), a.str("token") },
							  git_progress(a), json, error),
				    json, error);
	});
	add("bgitStatus", Lane::Git, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_status(a.str("dir"), a.strs("paths"), json, error), json, error);
	});
	add("bgitUnpushed", Lane::Git, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_unpushed(a.str("dir"), a.str("branch"), json, error), json, error);
	});
	add("bgitHead", Lane::Git, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_head(a.str("dir"), a.str("branch"), json, error), json, error);
	});
	add("bgitListFiles", Lane::Git, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_list_files(a.str("dir"), a.str("prefix"), json, error), json, error);
	});
	add("bgitWrite", Lane::Git, [](const Args &a) {
		std::vector<benthic::BgitFile> files;
		const Json *list = a.get("files");
		if (list && list->type == Json::Array)
			for (const Json &item : list->items) {
				benthic::BgitFile file;
				if (const Json *p = item.find("path"))
					file.path = p->type == Json::String ? p->text : std::string();
				const Json *t = item.find("text");
				file.remove = !t || t->type != Json::String;
				if (!file.remove)
					file.text = t->text;
				files.push_back(std::move(file));
			}
		std::string json, error;
		return json_or_fail(benthic::bgit_write(a.str("dir"), files, json, error), json, error);
	});
	add("bgitRead", Lane::Git, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_read(a.str("dir"), a.strs("paths"), json, error), json, error);
	});
	add("bgitDiff", Lane::Git, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_diff(a.str("dir"), a.str("fromCommit"), a.str("toCommit"), json, error),
				    json, error);
	});
	add("bgitDeletedPaths", Lane::Git, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_deleted_paths(a.str("dir"), a.str("branch"), a.strs("prefixes"), json, error),
				    json, error);
	});
	add("bgitFiles", Lane::Git, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::bgit_files(a.str("dir"), json, error), json, error);
	});
	add("bgitRemove", Lane::Git, [](const Args &a) {
		std::string error;
		if (benthic::bgit_remove(a.str("dir"), error))
			fail(error);
		return NOTHING;
	});
	add("bgitCancel", Lane::Immediate, [](const Args &) {
		benthic::bgit_cancel();
		return NOTHING;
	});

	// --- Own git repository: the token is only passed through, never kept or logged ---
	add("gitCheck", Lane::Network, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::git_check(a.str("url"), a.str("username"), a.str("token"), json, error), json, error);
	});
	add("gitConfigure", core, [](const Args &a) {
		std::string address, error;
		if (benthic::git_configure(a.str("url"), a.str("username"), a.str("token"), a.str("branch"), address, error))
			fail(error);
		return NOTHING;
	});
	add("gitCreateLog", core, [](const Args &) {
		std::string json, error;
		return json_or_fail(benthic::git_create_log(json, error), json, error);
	});

	// --- Editing ---
	add("editDive", core, [](const Args &a) {
		std::string json, error;
		if (benthic::edit_dive(a.i32("id"), a.str("changes"), json, error))
			fail(error);
		return edit_result(json);
	});
	// No error: an unknown trip gives what the facade writes.
	add("getTrip", core, [](const Args &a) {
		std::string json, error;
		benthic::trip_json(a.i32("id"), json, error);
		return S(json);
	});
	// One trip change: action is location, notes, remove, split, merge, add, ungroup, or create.
	add("tripAction", core, [](const Args &a) {
		std::string action = a.str("action"), value = a.str("value"), json, error;
		int tripId = a.i32("tripId"), diveId = a.i32("diveId"), otherId = a.i32("otherId");
		std::vector<int> ids = a.ints("diveIds");
		int ret;
		if (action == "location" || action == "notes")
			ret = benthic::edit_trip(tripId, action, value, json, error);
		else if (action == "remove")
			ret = ids.empty() ? benthic::trip_remove_dive(diveId, json, error) : benthic::trip_remove_dives(ids, json, error);
		else if (action == "split")
			ret = benthic::trip_split_at(diveId, json, error);
		else if (action == "merge")
			ret = benthic::trips_merge(tripId, otherId, json, error);
		else if (action == "add")
			ret = benthic::trip_add_dives(tripId, ids, json, error);
		else if (action == "ungroup")
			ret = benthic::trip_ungroup(tripId, json, error);
		else if (action == "create")
			ret = benthic::trip_create(ids, json, error);
		else {
			ret = -1;
			error = "BAD_REQUEST: unknown action " + action;
		}
		if (ret)
			fail(error);
		return edit_result(json);
	});
	add("diveComputers", core, [](const Args &) {
		std::string json;
		benthic::dive_computers(json);
		return S(json);
	});
	add("diveComputerAction", core, [](const Args &a) {
		std::string json, error;
		if (benthic::dive_computer_action(a.str("action"), a.str("model"), a.str("serial"), a.str("value"), a.str("intoModel"),
						    a.str("intoSerial"), json, error))
			fail(error);
		return edit_result(json);
	});
	// Read-only site queries: list, site, nearby, duplicates, without (dives without a site).
	add("siteQuery", core, [](const Args &a) {
		std::string kind = a.str("kind"), json, error;
		if (kind == "list")
			benthic::sites_json(json);
		else if (kind == "site")
			benthic::site_json(static_cast<uint32_t>(a.num("uuid")), json, error);
		else if (kind == "nearby")
			benthic::site_nearby(a.i32("lat"), a.i32("lon"), a.i32("a"), json);
		else if (kind == "duplicates")
			benthic::sites_duplicates(a.i32("a"), a.i32("b"), json);
		else if (kind == "without")
			benthic::dives_without_site(json);
		else
			json = "null";
		return S(json);
	});
	// Read-only free filter: "options", "search", or "dives" (identifiers of the matching dives).
	add("filterQuery", core, [](const Args &a) {
		std::string kind = a.str("kind"), json, error;
		if (kind == "options") {
			benthic::filter_options(json);
			return S(json);
		}
		if (kind == "search") {
			benthic::search_dives(a.str("fulltext"), json, error);
			return S(json);
		}
		std::vector<filter_rule> rules = rules_of(a.strs("rules"));
		if (benthic::filter_dives(a.str("fulltext"), a.str("mode"), rules, json, error))
			fail(error);
		return S(json);
	});
	add("createDive", core, [](const Args &a) {
		std::string json, error;
		if (benthic::create_dive(a.str("fields"), json, error))
			fail(error);
		return edit_result(json);
	});
	add("deleteDive", core, [](const Args &a) {
		std::string json, error;
		if (benthic::delete_dives(a.ints("ids"), json, error))
			fail(error);
		return edit_result(json);
	});
	add("mergeDives", core, [](const Args &a) {
		std::string json, error;
		if (benthic::merge_dives(a.ints("ids"), json, error))
			fail(error);
		return edit_result(json);
	});
	add("mergeNotedDives", core, [](const Args &a) {
		std::string json, error;
		if (benthic::merge_noted_dives(a.ints("ids"), json, error))
			fail(error);
		return edit_result(json);
	});
	add("editDives", core, [](const Args &a) {
		std::string json, error;
		if (benthic::edit_dives(a.ints("ids"), a.str("changes"), json, error))
			fail(error);
		return edit_result(json);
	});
	add("shiftTime", core, [](const Args &a) {
		std::string json, error;
		if (benthic::shift_time(a.ints("ids"), a.num("seconds"), json, error))
			fail(error);
		return edit_result(json);
	});
	// The stable dive ids: action "audit" lists every dive's id, "assign" writes the ones the app made.
	add("benthicIds", core, [](const Args &a) {
		std::string action = a.str("action"), json, error;
		if (action == "audit") {
			benthic::benthic_ids_json(json);
			return S(json);
		}
		if (benthic::assign_benthic_ids(a.str("assignments"), json, error))
			fail(error);
		return S(json);
	});
	add("renumberDives", core, [](const Args &a) {
		std::string json, error;
		if (benthic::renumber_dives(a.ints("ids"), a.i32("start"), json, error, a.ints("numbers")))
			fail(error);
		return edit_result(json);
	});
	add("importDives", core, [](const Args &a) {
		std::string json, error;
		if (benthic::import_dives(a.str("file"), a.str("source"), json, error))
			fail(error);
		return edit_result(json);
	});
	// Filter presets: action "list", "save" (rules as filterQuery) or "delete" (index).
	add("filterPresets", core, [](const Args &a) {
		std::string action = a.str("action"), json, error;
		if (action == "list") {
			benthic::filter_presets_json(json);
			return S(json);
		}
		int ret;
		if (action == "delete")
			ret = benthic::filter_preset_delete(a.i32("index", -1), json, error);
		else
			ret = benthic::filter_preset_save(a.str("name"), a.str("fulltext"), a.str("mode"), rules_of(a.strs("rules")), json,
							    error);
		if (ret)
			fail(error);
		return edit_result(json);
	});
	// Sync conflict: the read, the choice of a side, and taking the choice back.
	add("syncConflicts", core, [](const Args &) {
		std::string json, error;
		if (benthic::sync_conflicts(json, error))
			fail(error);
		return S(json);
	});
	add("resolveConflicts", core, [](const Args &a) {
		std::string error;
		if (benthic::resolve_conflicts(a.str("choices"), error))
			fail(error);
		return NOTHING;
	});
	// On the core thread like Android's: it works on the conflict the core thread holds.
	add("cancelConflictResolution", core, [](const Args &) {
		std::string error;
		if (benthic::cancel_conflict_resolution(error))
			fail(error);
		return NOTHING;
	});
	// One undoable site change: create, edit, geocode, merge, delete, deleteSite.
	add("siteAction", core, [](const Args &a) {
		std::string action = a.str("action"), field = a.str("field"), value = a.str("value"), json, error;
		uint32_t uuid = static_cast<uint32_t>(a.num("uuid")), other = static_cast<uint32_t>(a.num("other"));
		std::vector<uint32_t> uuids;
		for (long long v: a.longs("uuids"))
			uuids.push_back(static_cast<uint32_t>(v));
		int lat = a.i32("lat"), lon = a.i32("lon");
		int ret;
		if (action == "create")
			ret = benthic::site_create(value, lat, lon, json, error);
		else if (action == "edit")
			ret = benthic::site_edit(uuid, field, value, lat, lon, json, error);
		else if (action == "geocode")
			ret = benthic::site_geocode(uuid, a.str("country"), a.str("region"), a.str("county"), a.str("city"), json, error);
		else if (action == "merge")
			ret = benthic::sites_merge(uuid, other, json, error);
		else if (action == "delete")
			ret = benthic::sites_delete_unused(uuids, json, error);
		else if (action == "deleteSite")
			ret = benthic::site_delete(uuid, json, error);
		else {
			ret = -1;
			error = "BAD_REQUEST: unknown action " + action;
		}
		if (ret)
			fail(error);
		return edit_result(json);
	});
	// Read-only tools: cylinders (types), weights (types), desaturation.
	add("toolQuery", core, [](const Args &a) {
		std::string kind = a.str("kind"), json;
		if (kind == "cylinders")
			benthic::gas_cylinder_types(json);
		else if (kind == "weights")
			benthic::weight_types(json);
		else if (kind == "desaturation")
			benthic::desaturation(0, json);
		else
			json = "null";
		return S(json);
	});
	// The dives written to `path` (export_dives); read only for the logbook.
	add("exportDives", core, [](const Args &a) {
		std::string error;
		if (benthic::export_dives(a.ints("ids"), a.str("format"), a.flag("anonymize"), a.str("path"), error))
			fail(error);
		return NOTHING;
	});
	// A staged export replaced by its raw DEFLATE stream: {size, compressedSize, crc32, sha256}.
	add("deflateFile", core, [](const Args &a) {
		std::string json, error;
		return json_or_fail(benthic::deflate_file(a.str("path"), json, error), json, error);
	});
	// The whole loaded log as a plain .ssrf file (Subsurface's Save As).
	add("saveLogbookFile", core, [](const Args &a) {
		std::string error;
		if (benthic::save_logbook_file(a.str("path"), error))
			fail(error);
		return NOTHING;
	});
	add("undo", core, [](const Args &a) {
		std::string json, error;
		if (a.flag("redo") ? benthic::redo(json, error) : benthic::undo(json, error))
			fail(error);
		return edit_result(json);
	});
	add("sync", core, [](const Args &) {
		std::string json, error;
		if (benthic::sync(json, error))
			fail(error);
		return S(json);
	});
	add("listLoadedDives", core, [](const Args &) {
		std::string json;
		benthic::list_loaded_dives(json);
		return S(json);
	});
	// Desktop only: the logbook table's extra columns (task 2026-11-15-169).
	add("diveColumns", core, [](const Args &) {
		std::string json;
		benthic::dive_columns(json);
		return S(json);
	});
	add("saveLocal", core, [](const Args &) {
		std::string error;
		if (benthic::save_local(error))
			fail(error);
		return NOTHING;
	});
	add("getDive", core, [](const Args &a) {
		std::string json, error;
		if (benthic::get_dive(a.i32("id"), json, error))
			fail(error);
		return S(json);
	});
	add("getPrefs", core, [](const Args &) {
		std::string json;
		benthic::get_prefs(json);
		return S(json);
	});
	add("setPrefs", core, [](const Args &a) {
		std::string error;
		if (benthic::set_prefs(a.str("changes"), error))
			fail(error);
		return NOTHING;
	});
	// Cylinder types: list, library, added, defaults, standard, add, size, remove, rename, delete.
	add("cylinderTypes", core, [](const Args &a) {
		std::string action = a.str("action"), name = a.str("name"), value = a.str("value"), json, error;
		int ret;
		if (action == "list")
			ret = benthic::cylinder_types(json);
		else if (action == "library")
			ret = benthic::set_cylinder_library(value, error) ? -1 : benthic::cylinder_types(json);
		else if (action == "added")
			ret = benthic::set_added_cylinder_types(value, error) ? -1 : benthic::cylinder_types(json);
		else if (action == "defaults")
			ret = benthic::default_cylinder_types(json);
		else if (action == "standard") {
			benthic::reset_cylinder_library();
			ret = benthic::cylinder_types(json);
		} else if (action == "rename")
			ret = benthic::cylinder_type_rename(name, value, json, error);
		else if (action == "delete" || action == "deletePreview")
			ret = benthic::cylinder_type_delete(name, action == "deletePreview", json, error);
		else
			ret = benthic::cylinder_type_action(action, name, a.i32("ml"), a.i32("mbar"), json, error);
		if (ret)
			fail(error);
		return edit_result(json);
	});
	// Weight types: list, rename, remove.
	add("weightTypes", core, [](const Args &a) {
		std::string action = a.str("action"), json, error;
		int ret;
		if (action == "list")
			ret = benthic::weight_types(json);
		else if (action == "rename")
			ret = benthic::weight_type_rename(a.str("name"), a.str("value"), json, error);
		else if (action == "remove")
			ret = benthic::weight_type_remove(a.str("name"), json);
		else {
			ret = -1;
			error = "BAD_REQUEST: unknown action " + action;
		}
		if (ret)
			fail(error);
		return edit_result(json);
	});

	// --- Planner ---
	add("plannerSetup", core, [](const Args &) {
		std::string json;
		benthic::planner_setup(json);
		return S(json);
	});
	add("planDive", core, [](const Args &a) {
		std::string json, error;
		if (benthic::plan_dive(a.str("request"), json, error))
			fail(error);
		return S(json);
	});
	add("listPlans", core, [](const Args &) {
		std::string json;
		benthic::list_plans(json);
		return S(json);
	});
	add("savePlan", core, [](const Args &a) {
		std::string json, error;
		if (benthic::save_plan(a.str("request"), a.i32("replaceId"), json, error, a.str("title")))
			fail(error);
		return edit_result(json);
	});
	add("listDives", core, [](const Args &a) {
		std::string json, error;
		if (benthic::list_dives(a.str("repo"), json, error))
			fail(error);
		return S(json);
	});
	// Read-only statistics: kind "stats" with the criteria as JSON in `text`, or "values" with a field name.
	add("statsQuery", core, [](const Args &a) {
		std::string kind = a.str("kind"), text = a.str("text"), json, error;
		int rc = kind == "values" ? benthic::stats_values(text, json, error) : benthic::stats(text, json, error);
		if (rc)
			fail(error);
		return S(json);
	});

	// --- Download from a dive computer ---
	// Bluetooth comes from the window (Web Bluetooth) through WindowBtTransport: btRequest events out,
	// btReply and btNotify in.
	add("dcFromBluetoothName", Lane::Immediate, [](const Args &a) { return S(benthic::dc_from_bluetooth_name(a.str("name"))); });
	add("dcBluetoothModels", Lane::Immediate, [](const Args &) { return S(benthic::dc_bluetooth_models()); });
	// USB (docs/architecture.md, section 16): the models, and the USB HID computers plugged in (hidapi; libdivecomputer
	// opens them itself, as it opens the serial port named in a "serial" request). Neither touches the core's state.
	add("dcUsbModels", Lane::Immediate, [](const Args &) { return S(benthic::dc_usb_models()); });
	add("usbHidDevices", Lane::Immediate, [](const Args &) { return S(benthic::usb_hid_devices()); });
	add("downloadPartial", core, [](const Args &a) {
		std::string json, error;
		if (benthic::download_partial(a.str("action"), json, error))
			fail(error);
		return S(json);
	});
	add("downloadCancel", Lane::Immediate, [](const Args &) {
		benthic::download_cancel();
		window_bt().cancel();
		return NOTHING;
	});
	// Blocks for the whole download, on the core thread; `request` is the JSON of download_dives
	// (benthic.h), as the Kotlin plugin builds it. Progress comes as "downloadProgress" events ({json}).
	add("downloadDives", core, [](const Args &a) {
		window_bt().reset();
		benthic_compat::set_bt_transport(&window_bt());
		std::string json, error;
		int ret = benthic::download_dives(a.str("request"), send_download_progress, nullptr, json, error);
		benthic_compat::set_bt_transport(nullptr);
		if (ret)
			fail(error);
		return S(json);
	});
	// The window's answer to a btRequest, and the notifications it receives (sent without an id: no reply).
	add("btReply", Lane::Immediate, [](const Args &a) {
		if (a.obj)
			window_bt().on_reply(*a.obj);
		return NOTHING;
	});
	add("btNotify", Lane::Immediate, [](const Args &a) {
		if (a.obj)
			window_bt().on_notify(*a.obj);
		return NOTHING;
	});
}

// --- Dispatch ------------------------------------------------------------------------

struct Request {
	Json id; // echoed as it came
	std::string method;
	Json request; // keeps `args` alive
};

std::string id_text(const Json &id)
{
	if (id.type == Json::Number && id.is_integer)
		return std::to_string(id.integer);
	if (id.type == Json::String)
		return json_string(id.text);
	return "null";
}

void reply(const Json &id, const char *key, const std::string &value)
{
	emit("{\"id\":" + id_text(id) + ",\"" + key + "\":" + value + "}");
}

// A request without an id (btReply, btNotify: one per Bluetooth packet) gets no reply; its failure goes to stderr.
void execute(const Request &r, const Method &m)
{
	Args args;
	args.obj = r.request.find("args");
	bool silent = !r.request.find("id");
	try {
		Result result = m.run(args);
		if (!silent)
			reply(r.id, "result", result);
	} catch (const std::exception &e) {
		if (silent)
			fprintf(stderr, "benthic-host: %s: %s\n", r.method.c_str(), e.what());
		else
			reply(r.id, "error", json_string(e.what()));
	} catch (...) {
		if (!silent)
			reply(r.id, "error", json_string("Unknown error"));
	}
}

// A thread that runs its requests one after the other, in the order received.
class Worker {
public:
	Worker() : thread([this] { loop(); }) {}
	~Worker() { finish(); }

	void push(Request r, const Method *m)
	{
		{
			std::lock_guard<std::mutex> lock(mutex);
			queue.push_back({ std::move(r), m });
		}
		wake.notify_one();
	}
	// The requests already queued are done first.
	void finish()
	{
		{
			std::lock_guard<std::mutex> lock(mutex);
			closed = true;
		}
		wake.notify_one();
		if (thread.joinable())
			thread.join();
	}

private:
	void loop()
	{
		for (;;) {
			std::pair<Request, const Method *> job;
			{
				std::unique_lock<std::mutex> lock(mutex);
				wake.wait(lock, [this] { return closed || !queue.empty(); });
				if (queue.empty())
					return;
				job = std::move(queue.front());
				queue.pop_front();
			}
			execute(job.first, *job.second);
		}
	}

	std::mutex mutex;
	std::condition_variable wake;
	std::deque<std::pair<Request, const Method *>> queue;
	bool closed = false;
	std::thread thread; // last: started when the rest exists
};

void handle_line(const std::string &line, Worker &core, Worker &network, Worker &git)
{
	Request r;
	odhost::JsonParser parser(line);
	if (!parser.parse(r.request) || r.request.type != Json::Object) {
		reply(Json(), "error", json_string("Bad request: not a JSON object"));
		return;
	}
	if (const Json *id = r.request.find("id"))
		r.id = *id;
	const Json *name = r.request.find("method");
	if (!name || name->type != Json::String) {
		reply(r.id, "error", json_string("Bad request: no method"));
		return;
	}
	r.method = name->text;
	auto found = methods().find(r.method);
	if (found == methods().end()) {
		reply(r.id, "error", json_string("Unknown method " + r.method));
		return;
	}
	const Method &m = found->second;
	switch (m.lane) {
	case Lane::Core:
		core.push(std::move(r), &m);
		break;
	case Lane::Network:
		network.push(std::move(r), &m);
		break;
	case Lane::Git:
		git.push(std::move(r), &m);
		break;
	case Lane::Immediate:
		execute(r, m);
		break;
	}
}

} // namespace

int main()
{
#ifdef _WIN32
	_setmode(_fileno(stdin), _O_BINARY);
	_setmode(_fileno(stdout), _O_BINARY);
#else
	signal(SIGPIPE, SIG_IGN);
#endif
	std::ios::sync_with_stdio(false);
	register_methods();
	{
		Worker core, network, git;
		std::string line;
		while (std::getline(std::cin, line)) {
			if (!line.empty() && line.back() == '\r')
				line.pop_back();
			if (line.empty())
				continue;
			handle_line(line, core, network, git);
		}
		// stdin is closed: the queued requests finish, then the workers stop.
		core.finish();
		network.finish();
		git.finish();
	}
	return 0;
}
