package io.github.artistab25.musicfees;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioRouting;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Entrada de sonido con el aparato que elige el músico (interfaz USB, mezcladora, cable). El navegador interno de algunos
 * teléfonos enseña la interfaz en su lista pero graba con el micrófono interno; aquí se pide el aparato al sistema y se
 * comprueba cuál quedó de verdad. El sonido solo viaja de aquí a la app: no se guarda ni sale del teléfono.
 */
@CapacitorPlugin(name = "Entrada")
public class EntradaPlugin extends Plugin {
    private AudioRecord rec;
    private Thread loop;
    private volatile boolean on;

    private AudioManager manager() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    private static String kind(int t) {
        switch (t) {
            case AudioDeviceInfo.TYPE_BUILTIN_MIC: return "interno";
            case AudioDeviceInfo.TYPE_USB_DEVICE:
            case AudioDeviceInfo.TYPE_USB_ACCESSORY: return "usb";
            case AudioDeviceInfo.TYPE_USB_HEADSET: return "usb";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: return "cable";
            case AudioDeviceInfo.TYPE_LINE_ANALOG:
            case AudioDeviceInfo.TYPE_LINE_DIGITAL: return "linea";
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO: return "bluetooth";
            default: return "";
        }
    }

    private static int most(int[] l) {
        int m = 1;
        for (int c : l) m = Math.max(m, c);
        return m;
    }

    private static String label(AudioDeviceInfo d) {
        if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_MIC) return "Micrófono del teléfono";
        CharSequence n = d.getProductName();
        String name = n == null ? "" : n.toString();
        if (d.getType() == AudioDeviceInfo.TYPE_WIRED_HEADSET) return "Entrada de audífonos (cable)";
        return name.isEmpty() ? "Entrada " + kind(d.getType()) : name;
    }

    private AudioDeviceInfo find(int id) {
        for (AudioDeviceInfo d : manager().getDevices(AudioManager.GET_DEVICES_INPUTS)) if (d.getId() == id) return d;
        return null;
    }

    @PluginMethod
    public void list(PluginCall call) {
        JSArray l = new JSArray();
        boolean mic = false;
        for (AudioDeviceInfo d : manager().getDevices(AudioManager.GET_DEVICES_INPUTS)) {
            String k = kind(d.getType());
            if (k.isEmpty()) continue;
            // Muchos teléfonos anuncian varios micrófonos internos: con uno basta.
            if (k.equals("interno")) { if (mic) continue; mic = true; }
            JSObject o = new JSObject();
            o.put("id", d.getId());
            o.put("name", label(d));
            o.put("type", k);
            o.put("channels", most(d.getChannelCounts()));
            l.put(o);
        }
        JSObject r = new JSObject();
        r.put("devices", l);
        call.resolve(r);
    }

    @SuppressLint("MissingPermission")
    private AudioRecord build(int source, int rate, int mask) {
        try {
            int min = AudioRecord.getMinBufferSize(rate, mask, AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) return null;
            AudioRecord r = new AudioRecord(source, rate, mask, AudioFormat.ENCODING_PCM_16BIT, Math.max(min * 4, rate / 2));
            if (r.getState() == AudioRecord.STATE_INITIALIZED) return r;
            r.release();
        } catch (Exception e) { /* se prueba con otra combinación */ }
        return null;
    }

    @PluginMethod
    public void start(PluginCall call) {
        halt();
        if (getContext().checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Falta el permiso del micrófono", "NotAllowedError");
            return;
        }
        final int id = call.getInt("id", -1);
        final AudioDeviceInfo dev = find(id);
        if (dev == null) {
            call.reject("Esa entrada ya no está conectada", "NotFoundError");
            return;
        }
        // Sin procesar si el teléfono lo permite; si no, la de reconocimiento de voz, que no mueve el volumen sola.
        boolean raw = Build.VERSION.SDK_INT >= 24 && "true".equals(manager().getProperty("android.media.property.SUPPORT_AUDIO_SOURCE_UNPROCESSED"));
        int[] sources = raw ? new int[] { MediaRecorder.AudioSource.UNPROCESSED, MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC }
            : new int[] { MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC };
        int[] masks = most(dev.getChannelCounts()) >= 2 ? new int[] { AudioFormat.CHANNEL_IN_STEREO, AudioFormat.CHANNEL_IN_MONO } : new int[] { AudioFormat.CHANNEL_IN_MONO };
        AudioRecord r = null;
        int rate = 48000;
        search:
        for (int m : masks) for (int hz : new int[] { 48000, 44100 }) for (int s : sources) {
            r = build(s, hz, m);
            if (r != null) { rate = hz; break search; }
        }
        if (r == null) {
            call.reject("El sistema no dejó abrir esa entrada", "NotReadableError");
            return;
        }
        r.setPreferredDevice(dev);
        try {
            r.startRecording();
        } catch (IllegalStateException e) {
            r.release();
            call.reject("Otra app está usando la entrada", "NotReadableError");
            return;
        }
        rec = r;
        on = true;
        final AudioRecord me = r;
        final int ch = r.getChannelCount(), hz = rate;
        loop = new Thread(() -> read(me, ch, hz), "mf-entrada");
        loop.setPriority(Thread.MAX_PRIORITY);
        loop.start();
        // El sistema tarda un instante en decir a dónde quedó conectada.
        final Handler h = new Handler(Looper.getMainLooper());
        h.postDelayed(new Runnable() {
            int tries = 0;
            @Override
            public void run() {
                if (rec != me) { call.reject("Se cerró la entrada", "AbortError"); return; }
                AudioDeviceInfo to = me.getRoutedDevice();
                if (to == null && ++tries < 10) { h.postDelayed(this, 60); return; }
                JSObject o = new JSObject();
                o.put("rate", hz);
                o.put("channels", ch);
                o.put("routed", to == null ? label(dev) : label(to));
                o.put("routedId", to == null ? id : to.getId());
                call.resolve(o);
                if (Build.VERSION.SDK_INT >= 24 && to != null && to.getId() == id) {
                    me.addOnRoutingChangedListener((AudioRouting.OnRoutingChangedListener) x -> {
                        AudioDeviceInfo now = me.getRoutedDevice();
                        if (rec == me && now != null && now.getId() != id) lost("Se desconectó «" + label(dev) + "».");
                    }, h);
                }
            }
        }, 60);
    }

    private void read(AudioRecord r, int ch, int hz) {
        android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_AUDIO);
        short[] b = new short[(hz / 25) * ch]; // 40 ms
        ByteBuffer out = ByteBuffer.allocate(b.length * 2).order(ByteOrder.LITTLE_ENDIAN);
        while (on && rec == r) {
            int n = r.read(b, 0, b.length);
            if (n < 0) { if (on && rec == r) lost("La entrada de sonido dejó de responder."); return; }
            if (n == 0) continue;
            out.clear();
            out.asShortBuffer().put(b, 0, n);
            JSObject o = new JSObject();
            o.put("d", Base64.encodeToString(out.array(), 0, n * 2, Base64.NO_WRAP));
            notifyListeners("audio", o);
        }
    }

    private void lost(String why) {
        JSObject o = new JSObject();
        o.put("why", why);
        notifyListeners("lost", o);
    }

    private synchronized void halt() {
        on = false;
        AudioRecord r = rec;
        rec = null;
        if (r == null) return;
        try { r.stop(); } catch (IllegalStateException e) { /* ya estaba detenida */ }
        Thread t = loop;
        loop = null;
        if (t != null && t != Thread.currentThread()) try { t.join(300); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        r.release();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        halt();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        halt();
    }
}
