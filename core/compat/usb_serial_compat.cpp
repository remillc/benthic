// SPDX-License-Identifier: GPL-2.0
// USB serial cables on Android: Subsurface's core/serial_usb_android.cpp
// without Qt. Subsurface wraps its Java class AndroidSerial (usb-serial-for-
// android) in a libdivecomputer custom I/O stream; Benthic wraps the
// platform's SerialTransport (serial_transport.h) the same way. The read
// semantics are libdivecomputer's own for a serial port (serial_posix.c):
// a read waits until `size` bytes or the timeout (negative: no limit, 0: what
// is there), and says DC_STATUS_TIMEOUT when fewer came. Unlike Subsurface's
// AndroidSerial, poll and get_available are given (a few backends use them),
// and purge only drops the directions asked.
#include "core/compat/serial_transport.h"
#include "core/compat/bt_transport.h" // bt_log, the download's log
#include "core/libdivecomputer.h"

#include <libdivecomputer/custom.h>

#include <algorithm>
#include <chrono>
#include <thread>
#include <vector>

namespace benthic_compat {

namespace {

SerialTransport *current_transport = nullptr;

struct UsbSerial {
	SerialTransport *transport;
	int timeout = -1; // libdivecomputer's: negative waits for ever
	std::vector<unsigned char> buffer; // received by poll or get_available, not read yet
};

using Clock = std::chrono::steady_clock;

// One wait of the transport, at most `ms` (a negative timeout waits by
// slices, so that a cancellation or an unplugged cable ends it).
constexpr int SLICE_MS = 1000;

int remaining_ms(int timeout, Clock::time_point deadline)
{
	if (timeout < 0)
		return SLICE_MS;
	if (timeout == 0)
		return 0;
	auto left = std::chrono::duration_cast<std::chrono::milliseconds>(deadline - Clock::now()).count();
	return left > 0 ? static_cast<int>(left) : -1;
}

dc_status_t serial_set_timeout(void *io, int timeout)
{
	static_cast<UsbSerial *>(io)->timeout = timeout;
	return DC_STATUS_SUCCESS;
}

dc_status_t serial_set_break(void *io, unsigned int value)
{
	return static_cast<UsbSerial *>(io)->transport->set_break(value != 0) ? DC_STATUS_SUCCESS : DC_STATUS_IO;
}

dc_status_t serial_set_dtr(void *io, unsigned int value)
{
	return static_cast<UsbSerial *>(io)->transport->set_dtr(value != 0) ? DC_STATUS_SUCCESS : DC_STATUS_IO;
}

dc_status_t serial_set_rts(void *io, unsigned int value)
{
	return static_cast<UsbSerial *>(io)->transport->set_rts(value != 0) ? DC_STATUS_SUCCESS : DC_STATUS_IO;
}

// Flow control is not offered by usb-serial-for-android, and no dive computer uses it (Subsurface's AndroidSerial).
dc_status_t serial_configure(void *io, unsigned int baudrate, unsigned int databits, dc_parity_t parity,
			     dc_stopbits_t stopbits, dc_flowcontrol_t)
{
	auto *s = static_cast<UsbSerial *>(io);
	bt_log("USB serial: %u bauds, %u bits, parity %d, stop bits %d", baudrate, databits, (int)parity, (int)stopbits);
	if (s->transport->configure(baudrate, databits, parity, stopbits))
		return DC_STATUS_SUCCESS;
	bt_log("USB serial: configure failed: %s", s->transport->last_error().c_str());
	return DC_STATUS_IO;
}

// Takes up to `size` bytes from what poll or get_available received.
size_t take_buffered(UsbSerial *s, unsigned char *out, size_t size)
{
	size_t n = std::min(size, s->buffer.size());
	std::copy(s->buffer.begin(), s->buffer.begin() + n, out);
	s->buffer.erase(s->buffer.begin(), s->buffer.begin() + n);
	return n;
}

dc_status_t serial_read(void *io, void *data, size_t size, size_t *actual)
{
	auto *s = static_cast<UsbSerial *>(io);
	auto *out = static_cast<unsigned char *>(data);
	size_t got = take_buffered(s, out, size);
	Clock::time_point deadline = Clock::now() + std::chrono::milliseconds(std::max(s->timeout, 0));
	bool first = true;
	while (got < size) {
		int wait = remaining_ms(s->timeout, deadline);
		if (wait < 0 || (wait == 0 && !first))
			break;
		first = false;
		int n = s->transport->read(out + got, size - got, wait);
		if (n < 0) {
			bt_log("USB serial: read failed: %s", s->transport->last_error().c_str());
			if (actual)
				*actual = got;
			return DC_STATUS_IO;
		}
		got += static_cast<size_t>(n);
	}
	if (actual)
		*actual = got;
	return got == size ? DC_STATUS_SUCCESS : DC_STATUS_TIMEOUT;
}

dc_status_t serial_write(void *io, const void *data, size_t size, size_t *actual)
{
	auto *s = static_cast<UsbSerial *>(io);
	int n = s->transport->write(static_cast<const unsigned char *>(data), size, s->timeout);
	if (n < 0) {
		bt_log("USB serial: write failed: %s", s->transport->last_error().c_str());
		if (actual)
			*actual = 0;
		return DC_STATUS_IO;
	}
	if (actual)
		*actual = static_cast<size_t>(n);
	return static_cast<size_t>(n) == size ? DC_STATUS_SUCCESS : DC_STATUS_TIMEOUT;
}

// Waits until a byte can be read: it is kept for the next read.
dc_status_t serial_poll(void *io, int timeout)
{
	auto *s = static_cast<UsbSerial *>(io);
	if (!s->buffer.empty())
		return DC_STATUS_SUCCESS;
	Clock::time_point deadline = Clock::now() + std::chrono::milliseconds(std::max(timeout, 0));
	bool first = true;
	unsigned char chunk[256];
	for (;;) {
		int wait = remaining_ms(timeout, deadline);
		if (wait < 0 || (wait == 0 && !first))
			return DC_STATUS_TIMEOUT;
		first = false;
		int n = s->transport->read(chunk, sizeof(chunk), wait);
		if (n < 0)
			return DC_STATUS_IO;
		if (n > 0) {
			s->buffer.insert(s->buffer.end(), chunk, chunk + n);
			return DC_STATUS_SUCCESS;
		}
	}
}

dc_status_t serial_get_available(void *io, size_t *value)
{
	auto *s = static_cast<UsbSerial *>(io);
	unsigned char chunk[256];
	int n = s->transport->read(chunk, sizeof(chunk), 0);
	if (n < 0)
		return DC_STATUS_IO;
	s->buffer.insert(s->buffer.end(), chunk, chunk + n);
	if (value)
		*value = s->buffer.size();
	return DC_STATUS_SUCCESS;
}

dc_status_t serial_flush(void *)
{
	return DC_STATUS_SUCCESS;
}

dc_status_t serial_purge(void *io, dc_direction_t direction)
{
	auto *s = static_cast<UsbSerial *>(io);
	bool input = direction & DC_DIRECTION_INPUT, output = direction & DC_DIRECTION_OUTPUT;
	if (input)
		s->buffer.clear();
	return s->transport->purge(input, output) ? DC_STATUS_SUCCESS : DC_STATUS_IO;
}

dc_status_t serial_sleep(void *, unsigned int milliseconds)
{
	std::this_thread::sleep_for(std::chrono::milliseconds(milliseconds));
	return DC_STATUS_SUCCESS;
}

dc_status_t serial_close(void *io)
{
	auto *s = static_cast<UsbSerial *>(io);
	s->transport->close();
	delete s;
	return DC_STATUS_SUCCESS;
}

} // namespace

void set_serial_transport(SerialTransport *transport)
{
	current_transport = transport;
}

SerialTransport *serial_transport()
{
	return current_transport;
}

dc_status_t usb_serial_open(dc_iostream_t **iostream, dc_context_t *context, const std::string &address)
{
	SerialTransport *transport = current_transport;
	if (!transport) {
		bt_log("USB serial: no transport");
		return DC_STATUS_UNSUPPORTED;
	}
	bt_log("USB serial: opening %s", address.c_str());
	if (!transport->open(address)) {
		bt_log("USB serial: open failed: %s", transport->last_error().c_str());
		return DC_STATUS_NODEVICE;
	}
	static const dc_custom_cbs_t callbacks = {
		serial_set_timeout,   /* set_timeout */
		serial_set_break,     /* set_break */
		serial_set_dtr,       /* set_dtr */
		serial_set_rts,       /* set_rts */
		nullptr,              /* get_lines */
		serial_get_available, /* get_available */
		serial_configure,     /* configure */
		serial_poll,          /* poll */
		serial_read,          /* read */
		serial_write,         /* write */
		nullptr,              /* ioctl */
		serial_flush,         /* flush */
		serial_purge,         /* purge */
		serial_sleep,         /* sleep */
		serial_close,         /* close */
	};
	auto *s = new UsbSerial { transport };
	dc_status_t rc = dc_custom_open(iostream, context, DC_TRANSPORT_SERIAL, &callbacks, s);
	if (rc != DC_STATUS_SUCCESS) {
		transport->close();
		delete s;
	}
	return rc;
}

} // namespace benthic_compat

// Reached from Subsurface's divecomputer_device_open() on Android, when the
// download set device_data_t.androidUsbDeviceDescriptor: there the address of
// the device (a std::string, download.cpp).
dc_status_t serial_usb_android_open(dc_iostream_t **iostream, dc_context_t *context, void *androidUsbDevice)
{
	if (!androidUsbDevice)
		return DC_STATUS_NODEVICE;
	return benthic_compat::usb_serial_open(iostream, context, *static_cast<const std::string *>(androidUsbDevice));
}
