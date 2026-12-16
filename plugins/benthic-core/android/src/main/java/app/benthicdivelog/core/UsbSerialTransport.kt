// SPDX-License-Identifier: GPL-2.0
// USB serial cables (USB OTG): the Kotlin side of core/compat/serial_transport.h, ported from Subsurface's
// android-mobile/src/org/subsurfacedivelog/mobile/AndroidSerial.java (usb-serial-for-android) and the device list of its
// core/serial_usb_android.cpp. Every method blocks the core's thread until done, as the JNI bridge expects
// (benthic_jni.cpp, JniSerialTransport); libdivecomputer's own serial semantics (read until the size or the timeout,
// poll) are in core/compat/usb_serial_compat.cpp.
package app.benthicdivelog.core

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import android.util.Log
import com.hoho.android.usbserial.driver.CdcAcmSerialDriver
import com.hoho.android.usbserial.driver.FtdiSerialDriver
import com.hoho.android.usbserial.driver.ProbeTable
import com.hoho.android.usbserial.driver.ProlificSerialDriver
import com.hoho.android.usbserial.driver.UsbSerialDriver
import com.hoho.android.usbserial.driver.UsbSerialPort
import com.hoho.android.usbserial.driver.UsbSerialProber
import org.json.JSONArray
import org.json.JSONObject

/** The USB serial devices plugged in, their names and the permission to open them. */
internal object UsbSerialDevices {
    private const val TAG = "Benthic"
    const val ACTION_PERMISSION = "app.benthicdivelog.core.USB_PERMISSION"

    /** usb-serial-for-android's own table, with the dive computer makers' ids that Subsurface adds (AndroidSerial). */
    private val prober: UsbSerialProber by lazy {
        val table: ProbeTable = UsbSerialProber.getDefaultProbeTable()
        table.addProduct(0x0403, 0xf460, FtdiSerialDriver::class.java) // Oceanic
        table.addProduct(0x0403, 0xf680, FtdiSerialDriver::class.java) // Suunto
        table.addProduct(0x0403, 0x87d0, FtdiSerialDriver::class.java) // Cressi (Leonardo)
        table.addProduct(0x04b8, 0x0521, ProlificSerialDriver::class.java) // Mares (Nemo Sport), Cressi, Zeagle
        table.addProduct(0x04b8, 0x0522, ProlificSerialDriver::class.java)
        table.addProduct(0xffff, 0x0005, CdcAcmSerialDriver::class.java) // Mares Icon HD
        UsbSerialProber(table)
    }

    /** "usb:0403:f680": the device's address for the download (the first device with these ids is opened). */
    fun addressOf(device: UsbDevice): String = "usb:%04x:%04x".format(device.vendorId, device.productId)

    fun driverFor(device: UsbDevice): UsbSerialDriver? = prober.probeDevice(device)

    private fun manager(context: Context) = context.getSystemService(Context.USB_SERVICE) as UsbManager

    /**
     * The USB devices plugged in now, as JSON: [{transport: "serial", address, vid, pid, manufacturer, name, permission,
     * supported, serial?}]. `manufacturer` and `name` are the USB strings (the app guesses the dive computer from them,
     * lib/usb.js). `supported`: false for a device that is not a USB serial chip the download knows (the screen shows it
     * greyed, task 2026-12-16-612). `serial`: the USB serial number, readable once the permission is given; a chosen
     * model is remembered for the cable with it.
     */
    fun list(context: Context): String {
        val usb = manager(context)
        val out = JSONArray()
        for (device in usb.deviceList.values.sortedBy { it.deviceName }) {
            val supported = driverFor(device) != null
            val permitted = usb.hasPermission(device)
            val o = JSONObject()
                .put("transport", "serial")
                .put("address", addressOf(device))
                .put("vid", device.vendorId)
                .put("pid", device.productId)
                .put("manufacturer", safe { device.manufacturerName }.orEmpty())
                .put("name", safe { device.productName }.orEmpty())
                .put("permission", permitted)
                .put("supported", supported)
            if (permitted) safe { device.serialNumber }?.takeIf { it.isNotBlank() }?.let { o.put("serial", it) }
            out.put(o)
        }
        return out.toString()
    }

    /** The plugged device of an address, or null. */
    fun find(context: Context, address: String): UsbDevice? =
        manager(context).deviceList.values.firstOrNull { addressOf(it).equals(address, ignoreCase = true) && driverFor(it) != null }

    /**
     * Asks the system for the permission to open `device` (its dialog, « Autoriser Benthic à accéder à … »), then calls
     * `done` with the answer, on the main thread. At once when it is already given.
     */
    fun requestPermission(context: Context, device: UsbDevice, done: (Boolean) -> Unit) {
        val usb = manager(context)
        if (usb.hasPermission(device)) return done(true)
        val app = context.applicationContext
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) {
                if (intent.action != ACTION_PERMISSION) return
                app.unregisterReceiver(this)
                val granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false) || usb.hasPermission(device)
                Log.i(TAG, "USB permission for ${addressOf(device)}: $granted")
                done(granted)
            }
        }
        val filter = IntentFilter(ACTION_PERMISSION)
        if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        else @Suppress("UnspecifiedRegisterReceiverFlag") app.registerReceiver(receiver, filter)
        // Mutable: the system fills in the device and the answer. Explicit (our package): Android 14 requires it.
        val flags = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        val intent = Intent(ACTION_PERMISSION).setPackage(app.packageName)
        usb.requestPermission(device, PendingIntent.getBroadcast(app, 0, intent, flags))
    }

    private inline fun <T> safe(block: () -> T): T? = try {
        block()
    } catch (e: Exception) {
        null
    }
}

/** One USB serial device opened for a download; made for each download. */
internal class UsbSerialTransport(private val context: Context) {
    private var port: UsbSerialPort? = null
    private var lastError = ""
    /** Bytes the chip gave beyond what the core asked (a read takes whole USB packets). */
    private val pending = ArrayDeque<Byte>()
    @Volatile private var cancelled = false

    /** cancelDownload, off the core's thread: the next wait ends at once. */
    fun cancel() {
        cancelled = true
    }

    fun open(address: String): Boolean {
        val device = UsbSerialDevices.find(context, address) ?: return fail("$address is not plugged in")
        val driver = UsbSerialDevices.driverFor(device) ?: return fail("no driver for $address")
        val usb = context.getSystemService(Context.USB_SERVICE) as UsbManager
        val connection = usb.openDevice(device) ?: return fail("no permission for $address")
        return try {
            val p = driver.ports[0] // dive computer cables have one port
            p.open(connection)
            port = p
            Log.i(TAG, "USB serial: opened $address with ${driver.javaClass.simpleName}")
            true
        } catch (e: Exception) {
            connection.close()
            fail("open: ${e.message}")
        }
    }

    /** dc_parity_t is usb-serial-for-android's parity; dc_stopbits_t needs translating. */
    fun configure(baudrate: Int, databits: Int, parity: Int, stopbits: Int): Boolean = io("configure") {
        val stop = when (stopbits) {
            1 -> UsbSerialPort.STOPBITS_1_5
            2 -> UsbSerialPort.STOPBITS_2
            else -> UsbSerialPort.STOPBITS_1
        }
        it.setParameters(baudrate, databits, stop, parity)
    }

    fun setDtr(value: Boolean): Boolean = io("dtr") { it.dtr = value }

    fun setRts(value: Boolean): Boolean = io("rts") { it.rts = value }

    fun setBreak(value: Boolean): Boolean = io("break") { it.setBreak(value) }

    /** At most `max` bytes, waiting up to `timeoutMs` (0: what is there) for the first: empty after the timeout, null on error. */
    fun read(max: Int, timeoutMs: Int): ByteArray? {
        if (pending.isNotEmpty()) return take(max)
        if (cancelled) return fail("cancelled").let { null }
        val p = port ?: return fail("not open").let { null }
        return try {
            val buffer = ByteArray(maxOf(max, p.readEndpoint.maxPacketSize))
            // The library reads 0 as "no limit": a look without waiting is the shortest wait.
            val n = p.read(buffer, if (timeoutMs <= 0) 1 else timeoutMs)
            for (i in 0 until maxOf(n, 0)) pending.addLast(buffer[i])
            take(max)
        } catch (e: Exception) {
            fail("read: ${e.message}")
            null
        }
    }

    fun write(data: ByteArray, timeoutMs: Int): Int {
        if (cancelled) return fail("cancelled").let { -1 }
        val p = port ?: return fail("not open").let { -1 }
        return try {
            // The library reads 0 as "no limit", as libdivecomputer reads a negative timeout.
            p.write(data, if (timeoutMs < 0) 0 else maxOf(timeoutMs, 1))
            data.size
        } catch (e: Exception) {
            fail("write: ${e.message}")
            -1
        }
    }

    fun purge(input: Boolean, output: Boolean): Boolean {
        if (input) pending.clear()
        val p = port ?: return fail("not open")
        return try {
            p.purgeHwBuffers(output, input)
            true
        } catch (e: UnsupportedOperationException) {
            true // the chip has no such request: nothing to drop
        } catch (e: Exception) {
            fail("purge: ${e.message}")
        }
    }

    fun close() {
        try {
            port?.close()
        } catch (e: Exception) {
            Log.w(TAG, "USB serial: close: ${e.message}")
        }
        port = null
        pending.clear()
    }

    fun lastError(): String = lastError

    private fun take(max: Int): ByteArray {
        val n = minOf(max, pending.size)
        return ByteArray(n) { pending.removeFirst() }
    }

    private inline fun io(what: String, block: (UsbSerialPort) -> Unit): Boolean {
        val p = port ?: return fail("not open")
        return try {
            block(p)
            true
        } catch (e: Exception) {
            fail("$what: ${e.message}")
        }
    }

    private fun fail(message: String): Boolean {
        lastError = message
        Log.w(TAG, "USB serial: $message")
        return false
    }

    private companion object {
        const val TAG = "Benthic"
    }
}
