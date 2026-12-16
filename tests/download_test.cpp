// SPDX-License-Identifier: GPL-2.0
// Download from a dive computer without hardware: the port of Subsurface's
// Bluetooth code (core/compat/bluetooth_compat.cpp) driven through
// libdivecomputer's custom I/O by a scripted fake transport, the dive
// computer names (download.cpp), the download's failure paths, and the import
// of downloaded dives as one undoable step. Over USB: the port of Subsurface's
// Android serial stream (core/compat/usb_serial_compat.cpp) driven by a fake
// cable, the USB models, and the requests over USB.
// usage: download <a log the core reads> <other dives to import>
//   e.g. build/poc/download third_party/subsurface/dives/SampleDivesV2.ssrf \
//        third_party/subsurface/dives/TestDiveDM5.xml (at least 3 dives: the default water type)
#include "../core/libbenthic/benthic.h"
#include "../core/libbenthic/internal.h"
#include "core/compat/bt_transport.h"
#include "core/compat/serial_transport.h"

#include "core/bluetoothaddress.h"
#include "core/device.h"
#include "core/dive.h"
#include "core/divecomputer.h"
#include "core/divelog.h"
#include "core/file.h"
#include "core/libdivecomputer.h"
#include "core/pref.h"

#include <libdivecomputer/ble.h>
#include <libdivecomputer/context.h>
#include <libdivecomputer/iostream.h>

#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <deque>
#include <fstream>
#include <functional>
#include <sstream>
#include <string>
#include <thread>

using namespace benthic_compat;

static int failed = 0;

static void check(const char *what, bool ok, const std::string &detail = std::string())
{
	printf("%s %s%s%s\n", ok ? "ok  " : "FAIL", what, detail.empty() ? "" : ": ", detail.c_str());
	failed += !ok;
}

static std::atomic<bool> never_cancelled { false };
static std::atomic<bool> cancel_flag { false };

// A GATT server and an RFCOMM peer played from a script.
struct FakeTransport : BtTransport {
	bool connect_ok = true;
	bool rfcomm_ok = true;
	int rfcomm_attempts = 0;
	std::vector<BleService> services;
	std::vector<std::string> log; // "descriptor <char> <hex>", "write <char> <hex> <mode>", "read <char>"
	std::deque<std::pair<std::string, Bytes>> incoming;
	std::function<void(const std::string &, const Bytes &)> on_write;
	Bytes read_value;
	bool disconnect_when_empty = false;
	std::atomic<bool> *cancelled = &never_cancelled;
	bool closed = false;
	std::deque<unsigned char> rfcomm_in;
	Bytes rfcomm_out;

	static std::string hex(const Bytes &b)
	{
		std::string s;
		char buf[4];
		for (unsigned char c: b) {
			snprintf(buf, sizeof(buf), "%02x", c);
			s += buf;
		}
		return s;
	}
	bool ble_connect(const std::string &, bool, int) override { return connect_ok; }
	bool ble_discover(std::vector<BleService> &out, int) override
	{
		out = services;
		return true;
	}
	bool ble_write_descriptor(const std::string &, const std::string &c, const std::string &, const Bytes &value,
				  int) override
	{
		log.push_back("descriptor " + c + " " + hex(value));
		return true;
	}
	bool ble_write(const std::string &, const std::string &c, const Bytes &data, bool with_response, int) override
	{
		log.push_back("write " + c + " " + hex(data) + (with_response ? " response" : " noresponse"));
		if (on_write)
			on_write(c, data);
		return true;
	}
	bool ble_read(const std::string &, const std::string &c, Bytes &value, int) override
	{
		log.push_back("read " + c);
		value = read_value;
		return true;
	}
	int ble_receive(std::string &c, Bytes &data, int timeout_ms) override
	{
		auto end = std::chrono::steady_clock::now() + std::chrono::milliseconds(timeout_ms);
		for (;;) {
			if (*cancelled)
				return -1;
			if (!incoming.empty()) {
				c = incoming.front().first;
				data = incoming.front().second;
				incoming.pop_front();
				return 1;
			}
			if (disconnect_when_empty)
				return -1;
			if (std::chrono::steady_clock::now() >= end)
				return 0;
			std::this_thread::sleep_for(std::chrono::milliseconds(5));
		}
	}
	void ble_close() override { closed = true; }
	bool rfcomm_connect(const std::string &, int) override
	{
		rfcomm_attempts++;
		return rfcomm_ok;
	}
	int rfcomm_read(unsigned char *data, size_t size, int) override
	{
		if (*cancelled)
			return -1;
		size_t n = 0;
		while (n < size && !rfcomm_in.empty()) {
			data[n++] = rfcomm_in.front();
			rfcomm_in.pop_front();
		}
		return static_cast<int>(n);
	}
	int rfcomm_write(const unsigned char *data, size_t size) override
	{
		rfcomm_out.insert(rfcomm_out.end(), data, data + size);
		return static_cast<int>(size);
	}
	size_t rfcomm_available() override { return rfcomm_in.size(); }
	void rfcomm_close() override { closed = true; }
	std::string last_error() override { return "fake"; }
};

static const char *SHEARWATER_SERVICE = "fe25c237-0ece-443c-b0aa-e02033e7029d";
static const char *SHEARWATER_CHAR = "27b7570b-359e-45a3-91bb-cf7e70049bd2";
static const char *CCCD = "00002902-0000-1000-8000-00805f9b34fb";

static FakeTransport shearwater_like()
{
	FakeTransport t;
	t.services = {
		{ "00001800-0000-1000-8000-00805f9b34fb", { { "00002a00-0000-1000-8000-00805f9b34fb", BLE_PROP_READ, {} } } },
		{ "0000180f-0000-1000-8000-00805f9b34fb",
		  { { "00002a19-0000-1000-8000-00805f9b34fb", BLE_PROP_READ | BLE_PROP_NOTIFY, { CCCD } } } },
		{ "00001530-1212-efde-1523-785feabcd123",
		  { { "00001531-1212-efde-1523-785feabcd123", BLE_PROP_WRITE | BLE_PROP_NOTIFY, { CCCD } } } },
		{ SHEARWATER_SERVICE,
		  { { SHEARWATER_CHAR, BLE_PROP_WRITE | BLE_PROP_WRITE_NO_RESPONSE | BLE_PROP_NOTIFY,
		      { "00002901-0000-1000-8000-00805f9b34fb", CCCD } } } },
	};
	return t;
}

static void test_addresses()
{
	check("LE address", isBluetoothLowEnergyAddress("LE:00:13:43:0D:72:1C"));
	check("LE address is not Classic", !isBluetoothClassicAddress("LE:00:13:43:0D:72:1C"));
	check("BT address", isBluetoothClassicAddress("BT:00:13:43:0D:72:1C"));
	check("plain MAC is neither LE nor BT", !isBluetoothLowEnergyAddress("00:13:43:0D:72:1C") &&
						  !isBluetoothClassicAddress("00:13:43:0D:72:1C"));
	check("prefix removed", bluetoothAddressWithoutPrefix("LE:00:13:43:0D:72:1C") == "00:13:43:0D:72:1C");
	check("name and address", extractBluetoothAddress("Petrel 3 (LE:00:13:43:0D:72:1C)") == "LE:00:13:43:0D:72:1C");
	check("compact MAC", isBluetoothLowEnergyAddress("LE:0013430D721C"));
	check("not an address", !isBluetoothAddress("/dev/ttyUSB0"));
}

static void test_names()
{
	struct {
		const char *name, *expected;
	} cases[] = {
		{ "Petrel 3 6F2A", "{\"vendor\":\"Shearwater\",\"product\":\"Petrel 3\"}" },
		{ "Perdix 2 33B1", "{\"vendor\":\"Shearwater\",\"product\":\"Perdix 2\"}" },
		{ "Perdix 1ABC", "{\"vendor\":\"Shearwater\",\"product\":\"Perdix\"}" },
		{ "Petrel 1234", "{\"vendor\":\"Shearwater\",\"product\":\"Petrel 2\"}" },
		{ "Teric 0001", "{\"vendor\":\"Shearwater\",\"product\":\"Teric\"}" },
		{ "OSTC4-12345", "{\"vendor\":\"Heinrichs Weikamp\",\"product\":\"OSTC 4\"}" },
		{ "FQ123456", "{\"vendor\":\"Aqualung\",\"product\":\"i770R\"}" },
		{ "2_00af", "{\"vendor\":\"Cressi\",\"product\":\"Goa\"}" },
		{ "EON Steel 1234", "{\"vendor\":\"Suunto\",\"product\":\"EON Steel\"}" },
		{ "Galaxy Buds", "null" },
		{ "", "null" },
	};
	for (const auto &c: cases) {
		std::string got = benthic::dc_from_bluetooth_name(c.name);
		check((std::string("name ") + c.name).c_str(), got == c.expected, got);
	}
	std::string models = benthic::dc_bluetooth_models();
	check("models list has the Petrel 3 over BLE", models.find("{\"name\":\"Petrel 3\",\"ble\":true,\"classic\":false}") != std::string::npos);
	check("models list has the Perdix over both", models.find("{\"name\":\"Perdix\",\"ble\":true,\"classic\":true}") != std::string::npos);
	check("models list leaves out USB-only models", models.find("\"Uemis\"") == std::string::npos);
}

static void test_ble_stream()
{
	FakeTransport t = shearwater_like();
	set_bt_transport(&t);
	device_data_t data;
	data.vendor = "Shearwater";
	data.product = "Petrel 3";
	data.btname = "Petrel 3 6F2A";
	dc_context_t *context = nullptr;
	dc_context_new(&context);
	dc_iostream_t *io = nullptr;
	dc_status_t rc = ble_packet_open(&io, context, "LE:C8:5C:A2:11:22:33", &data);
	check("BLE open", rc == DC_STATUS_SUCCESS);
	if (rc != DC_STATUS_SUCCESS)
		return;
	check("notifications enabled on the Shearwater characteristic through its CCCD",
	      !t.log.empty() && t.log[0] == std::string("descriptor ") + SHEARWATER_CHAR + " 0100", t.log.empty() ? "" : t.log[0]);
	check("no other descriptor written (battery, upgrade service ignored)", t.log.size() == 1);

	unsigned char out[] = { 0xff, 0x01, 0x04, 0x00, 0x22, 0x80, 0x10, 0xc0 };
	size_t actual = 0;
	rc = dc_iostream_write(io, out, sizeof(out), &actual);
	check("write without response on the write characteristic",
	      rc == DC_STATUS_SUCCESS && actual == sizeof(out) &&
		      t.log.back() == std::string("write ") + SHEARWATER_CHAR + " ff010400228010c0 noresponse",
	      t.log.back());

	t.incoming.push_back({ SHEARWATER_CHAR, { 1, 2, 3 } });
	t.incoming.push_back({ SHEARWATER_CHAR, { 4, 5 } });
	unsigned char in[64];
	rc = dc_iostream_read(io, in, sizeof(in), &actual);
	check("read gives one notification", rc == DC_STATUS_SUCCESS && actual == 3 && in[0] == 1 && in[2] == 3);
	rc = dc_iostream_read(io, in, sizeof(in), &actual);
	check("read gives the next one", rc == DC_STATUS_SUCCESS && actual == 2 && in[0] == 4);

	dc_iostream_set_timeout(io, 50);
	rc = dc_iostream_read(io, in, sizeof(in), &actual);
	check("read times out", rc == DC_STATUS_TIMEOUT && actual == 0);

	t.incoming.push_back({ SHEARWATER_CHAR, Bytes(10, 7) });
	rc = dc_iostream_read(io, in, 4, &actual);
	check("packet larger than asked: truncated, IO error", rc == DC_STATUS_IO && actual == 4);

	t.incoming.push_back({ SHEARWATER_CHAR, { 9 } });
	rc = dc_iostream_poll(io, 10);
	check("poll sees a waiting packet", rc == DC_STATUS_SUCCESS);
	rc = dc_iostream_purge(io, DC_DIRECTION_INPUT);
	rc = dc_iostream_poll(io, 10);
	check("purge drops it", rc == DC_STATUS_TIMEOUT);

	char name[32] = {};
	rc = dc_iostream_ioctl(io, DC_IOCTL_BLE_GET_NAME, name, sizeof(name));
	check("ioctl BLE name", rc == DC_STATUS_SUCCESS && std::string(name) == "Petrel 3 6F2A", name);

	unsigned char request[sizeof(dc_ble_uuid_t) + 2];
	dc_ble_str2uuid(SHEARWATER_CHAR, request);
	t.read_value = { 0xab, 0xcd };
	rc = dc_iostream_ioctl(io, DC_IOCTL_BLE_CHARACTERISTIC_READ, request, sizeof(request));
	check("ioctl characteristic read", rc == DC_STATUS_SUCCESS && request[16] == 0xab && request[17] == 0xcd);

	t.disconnect_when_empty = true;
	dc_iostream_set_timeout(io, 5000);
	auto start = std::chrono::steady_clock::now();
	rc = dc_iostream_read(io, in, sizeof(in), &actual);
	auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - start).count();
	check("disconnection ends a read at once with an IO error", rc == DC_STATUS_IO && ms < 1000);

	dc_iostream_close(io);
	check("close closes the GATT connection", t.closed);
	dc_context_free(context);
	set_bt_transport(nullptr);
}

// Heinrichs Weikamp OSTC with the Telit module: credits (qt-ble.cpp,
// setupHwTerminalIo and characteristcStateChanged).
static void test_hw_credits()
{
	const char *rx = "00000001-0000-1000-8000-008025000000", *tx = "00000002-0000-1000-8000-008025000000",
		   *crx = "00000003-0000-1000-8000-008025000000", *ctx = "00000004-0000-1000-8000-008025000000";
	FakeTransport t;
	t.services = { { "0000fefb-0000-1000-8000-00805f9b34fb",
			 { { rx, BLE_PROP_WRITE, {} },
			   { tx, BLE_PROP_NOTIFY, { CCCD } },
			   { crx, BLE_PROP_WRITE, {} },
			   { ctx, BLE_PROP_INDICATE, { CCCD } } } } };
	set_bt_transport(&t);
	device_data_t data;
	data.vendor = "Heinrichs Weikamp";
	data.product = "OSTC 4";
	dc_context_t *context = nullptr;
	dc_context_new(&context);
	dc_iostream_t *io = nullptr;
	dc_status_t rc = ble_packet_open(&io, context, "00:80:25:AA:BB:CC", &data);
	check("OSTC open", rc == DC_STATUS_SUCCESS);
	if (rc != DC_STATUS_SUCCESS)
		return;
	check("credits TX indications, data TX notifications, 254 credits",
	      t.log.size() == 3 && t.log[0] == std::string("descriptor ") + ctx + " 0200" &&
		      t.log[1] == std::string("descriptor ") + tx + " 0100" && t.log[2] == std::string("write ") + crx + " fe response");
	// 222 packets bring the credits down to 32: 222 more are granted.
	for (int i = 0; i < 222; i++)
		t.incoming.push_back({ tx, { static_cast<unsigned char>(i) } });
	t.incoming.push_back({ ctx, { 1 } }); // not data: ignored
	unsigned char in[8];
	size_t actual;
	int got = 0;
	dc_iostream_set_timeout(io, 50);
	while (dc_iostream_read(io, in, sizeof(in), &actual) == DC_STATUS_SUCCESS)
		got++;
	check("every data packet read", got == 222, std::to_string(got));
	check("credits granted again at 32", t.log.size() == 4 && t.log[3] == std::string("write ") + crx + " de response",
	      t.log.back());
	dc_iostream_write(io, "ab", 2, &actual);
	check("data written on the data RX characteristic, with response",
	      t.log.back() == std::string("write ") + rx + " 6162 response", t.log.back());
	dc_iostream_close(io);
	dc_context_free(context);
	set_bt_transport(nullptr);
}

static void test_no_service()
{
	FakeTransport t;
	t.services = { { "0000180f-0000-1000-8000-00805f9b34fb",
			 { { "00002a19-0000-1000-8000-00805f9b34fb", BLE_PROP_READ | BLE_PROP_NOTIFY, { CCCD } } } } };
	set_bt_transport(&t);
	device_data_t data;
	data.vendor = "Shearwater";
	dc_context_t *context = nullptr;
	dc_context_new(&context);
	dc_iostream_t *io = nullptr;
	check("no serial service: open fails", ble_packet_open(&io, context, "C8:5C:A2:11:22:33", &data) == DC_STATUS_IO);
	check("and the connection is closed", t.closed);
	dc_context_free(context);
	set_bt_transport(nullptr);
}

static void test_rfcomm()
{
	FakeTransport t;
	set_bt_transport(&t);
	dc_context_t *context = nullptr;
	dc_context_new(&context);
	dc_iostream_t *io = nullptr;
	dc_status_t rc = rfcomm_stream_open(&io, context, "00:13:43:0D:72:1C");
	check("RFCOMM open", rc == DC_STATUS_SUCCESS);
	t.rfcomm_in = { 1, 2, 3, 4, 5 };
	unsigned char in[3];
	size_t actual;
	rc = dc_iostream_read(io, in, sizeof(in), &actual);
	check("RFCOMM partial read", rc == DC_STATUS_SUCCESS && actual == 3 && in[2] == 3);
	size_t available = 0;
	dc_iostream_get_available(io, &available);
	check("RFCOMM bytes available", available == 2);
	rc = dc_iostream_read(io, in, sizeof(in), nullptr);
	check("RFCOMM full read with too few bytes times out", rc == DC_STATUS_TIMEOUT);
	dc_iostream_write(io, "xyz", 3, &actual);
	check("RFCOMM write", t.rfcomm_out == Bytes({ 'x', 'y', 'z' }));
	dc_iostream_close(io);
	check("RFCOMM close", t.closed);
	dc_context_free(context);
	set_bt_transport(nullptr);
}

static std::string events;
static void on_progress(const std::string &json, void *)
{
	events += json + "\n";
}

// A USB serial cable played from a script: each read gives the next chunk
// (an empty chunk: nothing within the timeout).
struct FakeSerial : SerialTransport {
	bool open_ok = true, opened = false, closed = false, unplugged = false;
	std::string address;
	std::deque<Bytes> incoming;
	std::vector<std::string> log;
	std::vector<int> read_waits;
	Bytes written;

	bool open(const std::string &a) override
	{
		address = a;
		opened = open_ok;
		return open_ok;
	}
	bool configure(unsigned baudrate, unsigned databits, int parity, int stopbits) override
	{
		log.push_back("configure " + std::to_string(baudrate) + " " + std::to_string(databits) + " " +
			      std::to_string(parity) + " " + std::to_string(stopbits));
		return true;
	}
	bool set_dtr(bool v) override { log.push_back(std::string("dtr ") + (v ? "1" : "0")); return true; }
	bool set_rts(bool v) override { log.push_back(std::string("rts ") + (v ? "1" : "0")); return true; }
	bool set_break(bool v) override { log.push_back(std::string("break ") + (v ? "1" : "0")); return true; }
	int read(unsigned char *data, size_t size, int timeout_ms) override
	{
		read_waits.push_back(timeout_ms);
		if (unplugged)
			return -1;
		if (incoming.empty())
			return 0;
		Bytes &front = incoming.front();
		size_t n = std::min(size, front.size());
		memcpy(data, front.data(), n);
		front.erase(front.begin(), front.begin() + n);
		if (front.empty())
			incoming.pop_front();
		return static_cast<int>(n);
	}
	int write(const unsigned char *data, size_t size, int) override
	{
		if (unplugged)
			return -1;
		written.insert(written.end(), data, data + size);
		return static_cast<int>(size);
	}
	bool purge(bool input, bool output) override
	{
		log.push_back(std::string("purge ") + (input ? "in" : "") + (output ? "out" : ""));
		return true;
	}
	void close() override { closed = true; }
};

static void test_usb_serial_stream()
{
	dc_context_t *context = nullptr;
	dc_context_new(&context);
	dc_iostream_t *io = nullptr;
	set_serial_transport(nullptr);
	check("USB serial without a transport: unsupported", usb_serial_open(&io, context, "usb:0403:f680") == DC_STATUS_UNSUPPORTED);

	FakeSerial cable;
	cable.open_ok = false;
	set_serial_transport(&cable);
	check("USB serial that cannot open: no device", usb_serial_open(&io, context, "usb:0403:f680") == DC_STATUS_NODEVICE);

	cable = FakeSerial();
	set_serial_transport(&cable);
	// Reached as Subsurface's Android path reaches it: the address in androidUsbDeviceDescriptor.
	std::string address = "usb:0403:f680";
	dc_status_t rc = serial_usb_android_open(&io, context, &address);
	check("USB serial open", rc == DC_STATUS_SUCCESS && cable.opened && cable.address == "usb:0403:f680", cable.address);
	check("the stream is a serial one", dc_iostream_get_transport(io) == DC_TRANSPORT_SERIAL);

	rc = dc_iostream_configure(io, 9600, 8, DC_PARITY_ODD, DC_STOPBITS_TWO, DC_FLOWCONTROL_NONE);
	check("configure passes libdivecomputer's values", rc == DC_STATUS_SUCCESS && cable.log.back() == "configure 9600 8 1 2",
	      cable.log.empty() ? "" : cable.log.back());
	dc_iostream_set_dtr(io, 1);
	dc_iostream_set_rts(io, 0);
	check("DTR and RTS", cable.log.size() == 3 && cable.log[1] == "dtr 1" && cable.log[2] == "rts 0");

	// A read waits for every byte asked, across chunks.
	dc_iostream_set_timeout(io, 1000);
	cable.incoming = { { 1, 2 }, { 3 }, { 4, 5, 6 } };
	unsigned char in[8] = {};
	size_t actual = 0;
	rc = dc_iostream_read(io, in, 4, &actual);
	check("read gathers chunks up to the size", rc == DC_STATUS_SUCCESS && actual == 4 && in[0] == 1 && in[3] == 4,
	      std::to_string(actual));
	check("each wait is what is left of the timeout", !cable.read_waits.empty() && cable.read_waits.front() <= 1000 &&
							      cable.read_waits.front() > 900);
	rc = dc_iostream_read(io, in, 2, &actual);
	check("the rest of a chunk comes next", rc == DC_STATUS_SUCCESS && actual == 2 && in[0] == 5 && in[1] == 6);

	// Fewer bytes than asked within the timeout: TIMEOUT with what came.
	dc_iostream_set_timeout(io, 200);
	cable.incoming = { { 7 } };
	auto start = std::chrono::steady_clock::now();
	rc = dc_iostream_read(io, in, 3, &actual);
	auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - start).count();
	check("short read: TIMEOUT with the bytes received", rc == DC_STATUS_TIMEOUT && actual == 1 && in[0] == 7,
	      std::to_string(rc) + " " + std::to_string(actual));
	check("and it waited no longer than the timeout", ms < 1000, std::to_string(ms));

	// Timeout 0: only what is there, one look.
	dc_iostream_set_timeout(io, 0);
	cable.read_waits.clear();
	rc = dc_iostream_read(io, in, 2, &actual);
	check("timeout 0: one look without waiting", rc == DC_STATUS_TIMEOUT && actual == 0 && cable.read_waits.size() == 1 &&
							 cable.read_waits[0] == 0);

	// No timeout: waits by slices until every byte came.
	dc_iostream_set_timeout(io, -1);
	cable.read_waits.clear();
	cable.incoming = { {}, { 8 }, {}, { 9 } };
	rc = dc_iostream_read(io, in, 2, &actual);
	check("no timeout: waits until every byte came", rc == DC_STATUS_SUCCESS && actual == 2 && in[1] == 9 &&
							      cable.read_waits.size() == 4 && cable.read_waits[0] == 1000);

	// Poll keeps what it saw for the next read; get_available counts it.
	cable.incoming = { { 10, 11 } };
	rc = dc_iostream_poll(io, 100);
	check("poll sees a byte", rc == DC_STATUS_SUCCESS);
	size_t available = 0;
	dc_iostream_get_available(io, &available);
	check("get_available counts what poll kept", available == 2, std::to_string(available));
	dc_iostream_set_timeout(io, 100);
	rc = dc_iostream_read(io, in, 2, &actual);
	check("read gives what poll kept", rc == DC_STATUS_SUCCESS && actual == 2 && in[0] == 10 && in[1] == 11);
	rc = dc_iostream_poll(io, 50);
	check("poll times out", rc == DC_STATUS_TIMEOUT);

	// Purge drops only the directions asked (Subsurface's AndroidSerial dropped both).
	cable.incoming = { { 12 } };
	dc_iostream_poll(io, 50);
	dc_iostream_purge(io, DC_DIRECTION_OUTPUT);
	check("purge output only", cable.log.back() == "purge out");
	rc = dc_iostream_read(io, in, 1, &actual);
	check("received bytes kept after an output purge", rc == DC_STATUS_SUCCESS && in[0] == 12);
	cable.incoming = { { 13 } };
	dc_iostream_poll(io, 50);
	dc_iostream_purge(io, DC_DIRECTION_ALL);
	check("purge both", cable.log.back() == "purge inout");
	rc = dc_iostream_read(io, in, 1, &actual);
	check("received bytes dropped by an input purge", rc == DC_STATUS_TIMEOUT && actual == 0);

	unsigned char out[3] = { 0xa1, 0xa2, 0xa3 };
	rc = dc_iostream_write(io, out, 3, &actual);
	check("write", rc == DC_STATUS_SUCCESS && actual == 3 && cable.written.size() == 3 && cable.written[2] == 0xa3);

	// Unplugged: reads and writes fail at once.
	cable.unplugged = true;
	rc = dc_iostream_read(io, in, 1, &actual);
	check("unplugged: read IO error", rc == DC_STATUS_IO);
	rc = dc_iostream_write(io, out, 1, &actual);
	check("unplugged: write IO error", rc == DC_STATUS_IO);

	dc_iostream_close(io);
	check("close closes the cable", cable.closed);
	set_serial_transport(nullptr);
	dc_context_free(context);
}

static void test_usb_models()
{
	std::string models = benthic::dc_usb_models();
	check("USB models have the Vyper over serial", models.find("{\"name\":\"Vyper\",\"serial\":true,\"hid\":false}") != std::string::npos);
	check("USB models have the OSTC 3 over serial", models.find("{\"name\":\"OSTC 3\",\"serial\":true") != std::string::npos);
	check("USB models leave out Bluetooth-only models", models.find("\"Petrel 3\"") == std::string::npos);
	// Built without hidapi or libusb (as Android): no USB HID model, no HID device.
	check("no USB HID model without hidapi", models.find("\"hid\":true") == std::string::npos);
	check("no USB HID device without hidapi", benthic::usb_hid_devices() == "[]", benthic::usb_hid_devices());
}

static void test_usb_requests()
{
	std::string json, error;
	set_bt_transport(nullptr);
	int rc = benthic::download_dives("{\"vendor\":\"Suunto\",\"product\":\"Vyper\",\"address\":\"COM3\",\"transport\":\"radio\"}",
					 nullptr, nullptr, json, error);
	check("unknown transport", rc == -1 && error == "BAD_REQUEST: transport", error);
	rc = benthic::download_dives("{\"vendor\":\"Suunto\",\"product\":\"Vyper\",\"address\":\"usbhid\",\"transport\":\"usbhid\"}",
				     nullptr, nullptr, json, error);
	check("a serial model asked over USB HID", rc == -1 && error == "BAD_REQUEST: transport", error);
	rc = benthic::download_dives("{\"vendor\":\"Shearwater\",\"product\":\"Petrel 3\",\"address\":\"COM3\",\"transport\":\"serial\"}",
				     nullptr, nullptr, json, error);
	check("a Bluetooth-only model asked over USB", rc == -1 && error == "BAD_REQUEST: transport", error);

	// A serial port that does not exist: no Bluetooth transport is needed, the computer is not found.
	events.clear();
	rc = benthic::download_dives("{\"vendor\":\"Suunto\",\"product\":\"Vyper\",\"address\":\"/dev/benthic-no-such-port\","
				     "\"name\":\"USB cable\",\"transport\":\"serial\"}",
				     on_progress, nullptr, json, error);
	check("USB serial, no such port: NOT_FOUND", rc == -1 && error.rfind("NOT_FOUND", 0) == 0, error);
	check("USB progress said connecting", events.find("\"state\":\"connecting\"") != std::string::npos, events);
	check("and never connected", events.find("\"state\":\"connected\"") == std::string::npos, events);
	std::string prefs;
	benthic::get_prefs(prefs);
	check("USB computer remembered with its port",
	      prefs.find("\"vendor\":\"Suunto\",\"product\":\"Vyper\",\"device\":\"/dev/benthic-no-such-port\",\"name\":\"USB cable\"") !=
		      std::string::npos);
}

static void test_download_failures()
{
	std::string json, error;
	// Connection refused: NOT_FOUND; the computer is still remembered, as Subsurface does.
	FakeTransport t = shearwater_like();
	t.connect_ok = false;
	set_bt_transport(&t);
	std::string request = "{\"vendor\":\"Shearwater\",\"product\":\"Petrel 3\",\"address\":\"LE:C8:5C:A2:11:22:33\","
			      "\"name\":\"Petrel 3 6F2A\"}";
	events.clear();
	int rc = benthic::download_dives(request, on_progress, nullptr, json, error);
	check("connection refused: NOT_FOUND", rc == -1 && error.rfind("NOT_FOUND", 0) == 0, error);
	check("progress said connecting", events.find("\"state\":\"connecting\"") != std::string::npos, events);
	std::string prefs;
	benthic::get_prefs(prefs);
	check("computer remembered after the attempt",
	      prefs.find("{\"slot\":1,\"vendor\":\"Shearwater\",\"product\":\"Petrel 3\",\"device\":\"LE:C8:5C:A2:11:22:33\","
			 "\"name\":\"Petrel 3 6F2A\"}") != std::string::npos);

	// Connected, then the computer stops answering: FAILED.
	t = shearwater_like();
	t.disconnect_when_empty = true;
	set_bt_transport(&t);
	events.clear();
	rc = benthic::download_dives(request, on_progress, nullptr, json, error);
	check("connection lost: FAILED", rc == -1 && error.rfind("FAILED", 0) == 0, error);
	check("progress said connected", events.find("\"state\":\"connected\"") != std::string::npos);

	// Cancelled while waiting for the computer.
	t = shearwater_like();
	t.cancelled = &cancel_flag;
	set_bt_transport(&t);
	std::thread canceller([] {
		std::this_thread::sleep_for(std::chrono::milliseconds(300));
		benthic::download_cancel();
		cancel_flag = true;
	});
	rc = benthic::download_dives(request, on_progress, nullptr, json, error);
	canceller.join();
	check("cancelled: CANCELLED", rc == -1 && error == "CANCELLED", error);

	// Unknown model and bad requests.
	rc = benthic::download_dives("{\"vendor\":\"Nobody\",\"product\":\"X\",\"address\":\"LE:C8:5C:A2:11:22:33\"}", nullptr,
				       nullptr, json, error);
	check("unknown model", rc == -1 && error.rfind("UNKNOWN_COMPUTER", 0) == 0, error);
	rc = benthic::download_dives("{\"vendor\":\"Shearwater\"}", nullptr, nullptr, json, error);
	check("missing address", rc == -1 && error.rfind("BAD_REQUEST", 0) == 0, error);
	set_bt_transport(nullptr);
	rc = benthic::download_dives(request, nullptr, nullptr, json, error);
	check("no transport", rc == -1 && error == "NO_TRANSPORT", error);

	// The remembered computers go back into the core as the app keeps them.
	benthic::get_prefs(prefs);
	size_t at = prefs.find("\"diveComputerList\":");
	size_t end = prefs.find(']', at);
	std::string list = prefs.substr(at + 19, end - at - 18);
	benthic::set_prefs("{\"forgetDiveComputer\":0}", error);
	benthic::set_prefs("{\"diveComputerList\":" + list + "}", error);
	std::string again;
	benthic::get_prefs(again);
	check("diveComputerList set back", again == prefs);
}

// BLE first, then Bluetooth Classic when the BLE link fails and the device is
// also paired as Classic (the Perdix has both).
static void test_fallback()
{
	std::string json, error;
	const std::string perdix = "{\"vendor\":\"Shearwater\",\"product\":\"Perdix\",\"address\":\"LE:00:13:43:0D:72:1C\","
				   "\"name\":\"Perdix 1ABC\"";

	// BLE cannot connect, Classic can: the download goes on over Classic.
	FakeTransport t = shearwater_like();
	t.connect_ok = false;
	set_bt_transport(&t);
	events.clear();
	int rc = benthic::download_dives(perdix + ",\"classicAddress\":\"00:13:43:0D:72:1C\"}", on_progress, nullptr, json,
					   error);
	check("BLE fails, Classic paired: retried over Classic", t.rfcomm_attempts == 1);
	check("progress said retrying", events.find("\"state\":\"retrying\"") != std::string::npos);
	// The fake Classic peer never answers: the protocol fails, connected.
	check("over Classic the computer was reached (FAILED, not NOT_FOUND)", rc == -1 && error.rfind("FAILED", 0) == 0, error);
	std::string prefs;
	benthic::get_prefs(prefs);
	check("the Classic address is remembered", prefs.find("\"device\":\"00:13:43:0D:72:1C\"") != std::string::npos);

	// BLE cannot connect, Classic cannot either: NOT_FOUND after both.
	t = shearwater_like();
	t.connect_ok = false;
	t.rfcomm_ok = false;
	set_bt_transport(&t);
	rc = benthic::download_dives(perdix + ",\"classicAddress\":\"00:13:43:0D:72:1C\"}", on_progress, nullptr, json, error);
	check("both fail: NOT_FOUND", rc == -1 && error.rfind("NOT_FOUND", 0) == 0 && t.rfcomm_attempts == 1, error);

	// BLE fails, no Classic pairing: no second attempt.
	t = shearwater_like();
	t.connect_ok = false;
	set_bt_transport(&t);
	rc = benthic::download_dives(perdix + "}", on_progress, nullptr, json, error);
	check("BLE fails, not paired as Classic: NOT_FOUND, no Classic attempt",
	      rc == -1 && error.rfind("NOT_FOUND", 0) == 0 && t.rfcomm_attempts == 0, error);

	// A model without Classic (Petrel 3): no second attempt either.
	t = shearwater_like();
	t.connect_ok = false;
	set_bt_transport(&t);
	rc = benthic::download_dives("{\"vendor\":\"Shearwater\",\"product\":\"Petrel 3\",\"address\":\"LE:00:13:43:0D:72:1C\","
				       "\"classicAddress\":\"00:13:43:0D:72:1C\"}",
				       on_progress, nullptr, json, error);
	check("model without Classic: no Classic attempt", t.rfcomm_attempts == 0, error);

	// Cancelled by the diver: never retried.
	static std::atomic<bool> stop { false };
	t = shearwater_like();
	t.cancelled = &stop;
	set_bt_transport(&t);
	std::thread canceller([] {
		std::this_thread::sleep_for(std::chrono::milliseconds(300));
		benthic::download_cancel();
		stop = true;
	});
	rc = benthic::download_dives(perdix + ",\"classicAddress\":\"00:13:43:0D:72:1C\"}", on_progress, nullptr, json, error);
	canceller.join();
	check("cancelled: no Classic attempt", rc == -1 && error == "CANCELLED" && t.rfcomm_attempts == 0, error);
	set_bt_transport(nullptr);
}

// The downloaded dives as one undoable step, with the fingerprint (download.cpp,
// edit.cpp import_downloaded).
static void test_import_step(const char *file)
{
	std::string json, error;
	struct divelog log;
	if (parse_file(file, &log) || log.dives.empty()) {
		check("read the dives to import", false, file);
		return;
	}
	size_t imported = log.dives.size();
	// A fingerprint as do_libdivecomputer_import() leaves it.
	fingerprint_table previous;
	for (const fingerprint_record &fp: fingerprints) {
		fingerprint_record r;
		r.model = fp.model;
		r.serial = fp.serial;
		r.fsize = fp.fsize;
		r.fdeviceid = fp.fdeviceid;
		r.fdiveid = fp.fdiveid;
		r.raw_data = std::make_unique<unsigned char[]>(fp.fsize);
		memcpy(r.raw_data.get(), fp.raw_data.get(), fp.fsize);
		previous.push_back(std::move(r));
	}
	size_t fp_before = fingerprints.size();
	unsigned char raw[4] = { 1, 2, 3, 4 };
	create_fingerprint_node(fingerprints, 0x1234, 42, raw, sizeof(raw), 7, 8);
	int rc = benthic::internal::import_downloaded(log, "LE:C8:5C:A2:11:22:33", previous, json, error);
	check("downloaded dives imported", rc == 0 && json.rfind("{\"listChange\":true", 0) == 0, rc ? error : json);
	check("step text", benthic::undo_text() == "import " + std::to_string(imported) + (imported == 1 ? " dive" : " dives") +
							     " from LE:C8:5C:A2:11:22:33",
	      benthic::undo_text());
	check("fingerprint kept", fingerprints.size() == fp_before + 1);
	benthic::undo(json, error);
	check("undo removes the fingerprint too", fingerprints.size() == fp_before);
	benthic::redo(json, error);
	check("redo puts it back", fingerprints.size() == fp_before + 1);
	benthic::undo(json, error);
}

// The default water type (download_dives "defaultSalinity"): only dives with no
// salinity from the computer and no user_salinity get it.
static void test_default_salinity(const char *file)
{
	struct divelog log;
	if (parse_file(file, &log) || log.dives.size() < 3) {
		check("read the dives for the default water type", false, file);
		return;
	}
	log.dives[0]->user_salinity = 0;
	log.dives[0]->salinity = 0;
	log.dives[0]->dcs[0].salinity = 0;
	log.dives[1]->user_salinity = 0;
	log.dives[1]->dcs[0].salinity = 10300; // given by the computer
	log.dives[2]->user_salinity = 10000; // already chosen
	benthic::internal::apply_default_salinity(log, 0);
	check("0 changes nothing", log.dives[0]->user_salinity == 0);
	benthic::internal::apply_default_salinity(log, 10200);
	check("a dive without salinity gets the type", log.dives[0]->user_salinity == 10200);
	check("a salinity from the computer is kept and no type is added",
	      log.dives[1]->user_salinity == 0 && log.dives[1]->dcs[0].salinity == 10300);
	check("a salinity already chosen is kept", log.dives[2]->user_salinity == 10000);
}

// A downloaded dive after the last one of the log is numbered after it, even
// when the download also reads an older dive that is not in the log (edit.cpp,
// number_new_last_dives); the older one stays unnumbered, as in Subsurface.
static void test_numbering()
{
	std::string json, error;
	if (divelog.dives.empty()) {
		check("numbering: a log with dives", false);
		return;
	}
	dive &last = *divelog.dives.back();
	int saved_number = last.number;
	if (last.number <= 0)
		last.number = 100;
	int last_number = last.number;
	timestamp_t older_when = last.when - 3 * 24 * 3600, newer_when = last.when + 3 * 24 * 3600;
	struct divelog log;
	int k = 0;
	for (timestamp_t when: { older_when, newer_when, newer_when + 3600 * 5 }) {
		auto d = std::make_unique<dive>();
		d->when = when;
		divecomputer &dc = d->dcs[0];
		dc.when = when;
		dc.model = "Shearwater Petrel 3";
		dc.deviceid = 0x1234;
		dc.diveid = 0x100 + k++;
		dc.duration.seconds = 1800;
		dc.maxdepth.mm = 12000;
		log.dives.put(std::move(d));
	}
	fingerprint_table before;
	int rc = benthic::internal::import_downloaded(log, "LE:C8:5C:A2:11:22:33", before, json, error);
	check("numbering: imported", rc == 0, error);
	int older = -1, newer = -1, newest = -1;
	for (auto &d: divelog.dives) {
		if (d->when == older_when)
			older = d->number;
		else if (d->when == newer_when)
			newer = d->number;
		else if (d->when == newer_when + 3600 * 5)
			newest = d->number;
	}
	check("numbering: the new dives follow the last number",
	      newer == last_number + 1 && newest == last_number + 2,
	      std::to_string(newer) + " " + std::to_string(newest) + " after " + std::to_string(last_number));
	check("numbering: the older dive stays unnumbered", older == 0, std::to_string(older));
	benthic::undo(json, error);
	divelog.dives.back()->number = saved_number;
}

// A downloaded dive that overlaps a dive already in the log, from another dive
// computer (14 November 2026: a Perdix AI downloaded over a dive logged by a
// Petrel 3, which Christian then believed lost). Subsurface merges them into one
// dive (prefer_imported): the downloaded computer first, the other one kept,
// since the models differ (dive.cpp, remove_redundant_dc). The app reads the
// list from get_dive's "diveComputers": both must be there, in that order.
static void test_merged_computers()
{
	std::string json, error;
	dive *old = nullptr;
	for (auto &d: divelog.dives)
		if (!d->dcs[0].model.empty() && d->duration.seconds > 600 && d->maxdepth.mm > 3000)
			old = d.get();
	if (!old) {
		check("merged computers: a dive with a computer in the log", false);
		return;
	}
	const std::string old_model = old->dcs[0].model;
	const size_t dives_before = divelog.dives.size(), dcs_before = old->dcs.size();
	struct divelog log;
	auto d = std::make_unique<dive>();
	// The other computer's clock is 30 s off; same depth and length.
	d->when = old->when + 30;
	d->duration = old->duration;
	d->maxdepth = old->maxdepth;
	d->meandepth = old->meandepth;
	divecomputer &dc = d->dcs[0];
	dc.when = d->when;
	dc.model = "Shearwater Perdix AI";
	dc.deviceid = 0x5678;
	dc.diveid = 0x777;
	dc.duration = old->duration;
	dc.maxdepth = old->maxdepth;
	dc.meandepth = old->meandepth;
	log.dives.put(std::move(d));
	fingerprint_table before;
	int rc = benthic::internal::import_downloaded(log, "LE:C8:5C:A2:44:55:66", before, json, error);
	check("merged computers: imported", rc == 0, error);
	check("merged computers: the result says one dive was merged", json.find("\"merged\":1") != std::string::npos, json);
	check("merged computers: merged, no new dive", divelog.dives.size() == dives_before,
	      std::to_string(divelog.dives.size()) + " dives, were " + std::to_string(dives_before));
	const dive *merged = nullptr;
	for (auto &x: divelog.dives)
		for (auto &c: x->dcs)
			if (c.model == "Shearwater Perdix AI" && c.diveid == 0x777)
				merged = x.get();
	check("merged computers: the downloaded computer is in a dive", merged != nullptr);
	if (merged) {
		check("merged computers: one computer more", merged->dcs.size() == dcs_before + 1,
		      std::to_string(merged->dcs.size()) + " computers");
		check("merged computers: the downloaded one first", merged->dcs[0].model == "Shearwater Perdix AI", merged->dcs[0].model);
		check("merged computers: the result names the merged dive",
		      json.find("\"mergedIds\":[" + std::to_string(merged->id) + "]") != std::string::npos, json);
		bool kept = false;
		for (size_t i = 1; i < merged->dcs.size(); i++)
			kept |= merged->dcs[i].model == old_model;
		check("merged computers: the computer already logged is kept", kept, old_model);
		// What the dive detail reads.
		std::string detail;
		benthic::get_dive(merged->id, detail, error);
		size_t list = detail.find("\"diveComputers\":[");
		size_t first = detail.find("Shearwater Perdix AI", list), second = detail.find(old_model, list);
		// « Définir comme principal » (task 2026-11-14-144): edit_dive {"mainComputer": n}, Subsurface's
		// MoveDiveComputerToFront. The computers change places; the dive keeps its id and its start
		// time (the dive's own, not the computer's), and undo puts them back.
		{
			int merged_id = merged->id;
			timestamp_t when = merged->when;
			std::string result;
			int mrc = benthic::edit_dive(merged_id, "{\"mainComputer\":1}", result, error);
			const dive *m = divelog.dives.get_by_uniq_id(merged_id);
			check("make main: done", mrc == 0 && m, error);
			if (m) {
				check("make main: the computer already logged is first", m->dcs[0].model == old_model, m->dcs[0].model);
				check("make main: the downloaded one is kept second", m->dcs.size() == 2 && m->dcs[1].model == "Shearwater Perdix AI");
				check("make main: the start time does not change", m->when == when);
			}
			benthic::undo(result, error);
			m = divelog.dives.get_by_uniq_id(merged_id);
			check("make main: undo puts the downloaded one first again", m && m->dcs[0].model == "Shearwater Perdix AI");
		}
		check("merged computers: get_dive lists both, the downloaded one first",
		      list != std::string::npos && first != std::string::npos && second != std::string::npos && first < second,
		      detail.substr(list == std::string::npos ? 0 : list, 200));
	}
	const timestamp_t old_when = old->when;
	benthic::undo(json, error);
	bool perdix_left = false, restored = false;
	for (auto &x: divelog.dives) {
		for (auto &c: x->dcs)
			perdix_left |= c.diveid == 0x777;
		if (x->when == old_when && x->dcs.size() == dcs_before && x->dcs[0].model == old_model)
			restored = true;
	}
	check("merged computers: undo gives the dive back with its own computers",
	      divelog.dives.size() == dives_before && !perdix_left && restored);
}

// A download cut after some dives (a stream lost, or cancelled): the dives
// received are offered, as Subsurface-mobile does (download_partial).
static void test_partial(const char *file)
{
	std::string json, error;
	benthic::download_partial("count", json, error);
	check("no dives kept aside after failures without dives", json == "{\"dives\":0}", json);

	for (const char *choice: { "keep", "discard" }) {
		struct divelog log;
		if (parse_file(file, &log) || log.dives.empty()) {
			check("read the dives received", false, file);
			return;
		}
		size_t received = log.dives.size();
		// The state do_libdivecomputer_import() leaves: the fingerprint of the
		// newest dive received is in the core's table.
		fingerprint_table before;
		for (const fingerprint_record &fp: fingerprints) {
			fingerprint_record r;
			r.model = fp.model;
			r.serial = fp.serial;
			r.fsize = fp.fsize;
			r.fdeviceid = fp.fdeviceid;
			r.fdiveid = fp.fdiveid;
			r.raw_data = std::make_unique<unsigned char[]>(fp.fsize);
			memcpy(r.raw_data.get(), fp.raw_data.get(), fp.fsize);
			before.push_back(std::move(r));
		}
		size_t fp_before = fingerprints.size();
		unsigned char raw[4] = { 9, 8, 7, 6 };
		create_fingerprint_node(fingerprints, 0x4321, 7, raw, sizeof(raw), 1, 2);
		std::string undo_before = benthic::undo_text();
		benthic::internal::DownloadedComputer computer { "LE:C8:5C:A2:11:22:33", "Shearwater", "Petrel 3", 42, 99 };
		int rc = benthic::internal::finish_download(log, computer, "FAILED: Dive data import error", before, json, error);
		check("cut download: FAILED", rc == -1 && error.rfind("FAILED", 0) == 0, error);
		check("cut download: nothing added, fingerprint table as before",
		      benthic::undo_text() == undo_before && fingerprints.size() == fp_before);
		benthic::download_partial("count", json, error);
		check("cut download: the dives received are offered", json == "{\"dives\":" + std::to_string(received) + "}", json);
		if (std::string(choice) == "discard") {
			benthic::download_partial("discard", json, error);
			benthic::download_partial("count", json, error);
			check("dropped: none offered any more", json == "{\"dives\":0}", json);
			rc = benthic::download_partial("keep", json, error);
			check("dropped: nothing to keep", rc == -1 && error == "NO_PARTIAL", error);
			check("dropped: fingerprint table unchanged", fingerprints.size() == fp_before);
			continue;
		}
		rc = benthic::download_partial("keep", json, error);
		check("kept: one step", rc == 0 && json.find("\"downloaded\":" + std::to_string(received)) != std::string::npos &&
					       json.find("\"listChange\":true") != std::string::npos,
		      rc ? error : json);
		check("kept: step text", benthic::undo_text().find("from LE:C8:5C:A2:11:22:33") != std::string::npos,
		      benthic::undo_text());
		check("kept: the fingerprint of the newest dive received", fingerprints.size() == fp_before + 1 &&
								     fingerprints.back().model == 0x4321);
		benthic::undo(json, error);
		check("kept, undone: fingerprint table as before", fingerprints.size() == fp_before);
		benthic::redo(json, error);
		check("kept, redone: the fingerprint again", fingerprints.size() == fp_before + 1);
		benthic::undo(json, error);
		benthic::download_partial("count", json, error);
		check("kept: none offered any more", json == "{\"dives\":0}", json);
	}
}

// The dive computer's clock (task 2026-12-01-473): Subsurface's own step (do_libdivecomputer_import(), sync_time)
// gives its answer as a progress line; the façade reads it from there and returns it with the result.
static void test_clock()
{
	check("clock line: set", benthic::internal::clock_outcome("Time sync complete") == "set");
	check("clock line: unsupported", benthic::internal::clock_outcome("Time sync not supported by dive computer") == "unsupported");
	check("clock line: failed", benthic::internal::clock_outcome("Time sync failed") == "failed");
	check("clock line: the step's start is no answer", benthic::internal::clock_outcome("Syncing dive computer time ...").empty());
	check("clock line: another line is no answer", benthic::internal::clock_outcome("Import complete").empty());

	// The texts are Subsurface's: a new pin that rewords them must fail here, not silently lose the card.
	const char *source = "third_party/subsurface/core/libdivecomputer.cpp";
	std::ifstream in(source);
	if (in) {
		std::stringstream text;
		text << in.rdbuf();
		std::string s = text.str();
		for (const char *line: { "\"Syncing dive computer time ...\"", "\"Time sync complete\"",
					 "\"Time sync not supported by dive computer\"", "\"Time sync failed\"" })
			check((std::string("pinned Subsurface says ") + line).c_str(), s.find(line) != std::string::npos);
		check("pinned Subsurface syncs the clock after a successful import only",
		      s.find("if (err.empty() && data->sync_time)") != std::string::npos);
	} else {
		printf("note: %s not found (run from the repository root): Subsurface's clock lines not checked\n", source);
	}

	// The request accepts "syncTime"; a download that fails has no clock answer.
	std::string json, error;
	FakeTransport t = shearwater_like();
	t.connect_ok = false;
	set_bt_transport(&t);
	int rc = benthic::download_dives("{\"vendor\":\"Shearwater\",\"product\":\"Petrel 3\",\"address\":\"LE:C8:5C:A2:11:22:33\","
					 "\"name\":\"Petrel 3 6F2A\",\"syncTime\":true}",
					 on_progress, nullptr, json, error);
	check("syncTime is a known request field", rc == -1 && error.rfind("NOT_FOUND", 0) == 0, error);

	// The result: "clock" only when the step answered.
	struct divelog none;
	// finish_download() puts `before` back as the core's table when nothing is added: a copy of the table as it is.
	auto table_now = [] {
		fingerprint_table copy;
		for (const fingerprint_record &fp: fingerprints) {
			fingerprint_record r;
			r.model = fp.model;
			r.serial = fp.serial;
			r.fsize = fp.fsize;
			r.fdeviceid = fp.fdeviceid;
			r.fdiveid = fp.fdiveid;
			r.raw_data = std::make_unique<unsigned char[]>(fp.fsize);
			memcpy(r.raw_data.get(), fp.raw_data.get(), fp.fsize);
			copy.push_back(std::move(r));
		}
		return copy;
	};
	fingerprint_table before = table_now();
	benthic::internal::DownloadedComputer computer { "LE:C8:5C:A2:11:22:33", "Shearwater", "Petrel 3", 42, 99, "unsupported" };
	rc = benthic::internal::finish_download(none, computer, "", before, json, error);
	check("result has the clock answer", rc == 0 && json.find("\"clock\":{\"status\":\"unsupported\"}") != std::string::npos,
	      rc ? error : json);
	computer.clock = "set";
	before = table_now();
	rc = benthic::internal::finish_download(none, computer, "", before, json, error);
	check("result has the clock set", rc == 0 && json.find("\"clock\":{\"status\":\"set\"}") != std::string::npos, json);
	computer.clock.clear();
	before = table_now();
	rc = benthic::internal::finish_download(none, computer, "", before, json, error);
	check("no clock step: no clock in the result", rc == 0 && json.find("\"clock\"") == std::string::npos, json);
	// A failed write is no failure of the download.
	computer.clock = "failed";
	before = table_now();
	rc = benthic::internal::finish_download(none, computer, "", before, json, error);
	check("a failed clock write keeps the download a success", rc == 0 && json.find("\"clock\":{\"status\":\"failed\"}") != std::string::npos,
	      rc ? error : json);
}

int main(int argc, char **argv)
{
	if (argc < 3) {
		fprintf(stderr, "usage: %s <log> <other dives to import>\n", argv[0]);
		return 2;
	}
	benthic::init();
	test_addresses();
	test_names();
	test_ble_stream();
	test_hw_credits();
	test_no_service();
	test_rfcomm();
	test_usb_serial_stream();
	test_usb_models();

	std::string json, error;
	if (benthic::list_dives(argv[1], json, error)) {
		fprintf(stderr, "cannot read %s: %s\n", argv[1], error.c_str());
		return 2;
	}
	test_download_failures();
	test_usb_requests();
	test_fallback();
	test_import_step(argv[2]);
	test_default_salinity(argv[2]);
	test_numbering();
	test_merged_computers();
	test_partial(argv[2]);
	test_clock();
	printf("%s\n", failed ? "FAILED" : "all passed");
	return failed ? 1 : 0;
}
