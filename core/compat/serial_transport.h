// SPDX-License-Identifier: GPL-2.0
// USB serial transport of the platform, used by usb_serial_compat.cpp (the
// port of Subsurface's core/serial_usb_android.cpp without Qt).
//
// Subsurface reaches a USB serial cable (FTDI, Silicon Labs CP210x, Prolific
// PL2303, WCH CH34x, CDC-ACM) on Android through its Java class AndroidSerial
// and the usb-serial-for-android library; Benthic does the same from Kotlin
// (plugins/benthic-core/android/.../UsbSerialTransport.kt). The platform only
// provides the primitive operations below, each one synchronous and blocking
// the calling thread (the core's thread). Everything libdivecomputer expects
// of a serial port (read until the size or the timeout, poll, purge, the
// libdivecomputer status codes) is in usb_serial_compat.cpp.
//
// The desktop does not use it: there libdivecomputer opens the serial port
// itself (dc_serial_open, "COM3", "/dev/ttyUSB0").
#ifndef BENTHIC_SERIAL_TRANSPORT_H
#define BENTHIC_SERIAL_TRANSPORT_H

#include <libdivecomputer/context.h>
#include <libdivecomputer/iostream.h>

#include <cstddef>
#include <string>

namespace benthic_compat {

class SerialTransport {
public:
	virtual ~SerialTransport() = default;

	// Opens the device `address` (the platform's own name for it, e.g.
	// "usb:0403:f680" on Android). True once open.
	virtual bool open(const std::string &address) = 0;
	// parity: libdivecomputer's dc_parity_t (0 none, 1 odd, 2 even, 3 mark,
	// 4 space); stopbits: dc_stopbits_t (0 one, 1 one and a half, 2 two).
	virtual bool configure(unsigned baudrate, unsigned databits, int parity, int stopbits) = 0;
	virtual bool set_dtr(bool value) = 0;
	virtual bool set_rts(bool value) = 0;
	virtual bool set_break(bool value) = 0;
	// Bytes received, at most `size`, waiting up to timeout_ms (0: what is
	// already there) for the first one: the number of bytes, 0 after the
	// timeout, -1 on error (unplugged, cancelled).
	virtual int read(unsigned char *data, size_t size, int timeout_ms) = 0;
	// Bytes written, or -1.
	virtual int write(const unsigned char *data, size_t size, int timeout_ms) = 0;
	// Drops what the chip holds, received (`input`) and not sent yet (`output`).
	virtual bool purge(bool input, bool output) = 0;
	virtual void close() = 0;

	// The platform's text for the last failure, for the log.
	virtual std::string last_error() { return std::string(); }
};

// The transport used by serial_usb_android_open(); set by the platform
// before a download, nullptr afterwards. Not owned.
void set_serial_transport(SerialTransport *transport);
SerialTransport *serial_transport();

// Opens the serial transport on `address` as a libdivecomputer I/O stream
// (dc_custom_open): what Subsurface's serial_usb_android_open() returns. The
// download reaches it through device_data_t.androidUsbDeviceDescriptor (a
// std::string *, the address) on Android; the tests call it directly.
dc_status_t usb_serial_open(dc_iostream_t **iostream, dc_context_t *context, const std::string &address);

} // namespace benthic_compat

#endif
