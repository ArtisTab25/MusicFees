package io.github.artistab25.musicfees;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Copia automática fuera de la app: se elige una vez un archivo (en el teléfono, Drive u otra nube) y luego se actualiza solo. */
@CapacitorPlugin(name = "Copia")
public class CopiaPlugin extends Plugin {
    @PluginMethod
    public void elegir(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("application/zip");
        i.putExtra(Intent.EXTRA_TITLE, call.getString("nombre", "MusicFees-copia.zip"));
        startActivityForResult(call, i, "elegido");
    }

    @ActivityCallback
    private void elegido(PluginCall call, ActivityResult r) {
        if (call == null) return;
        Uri u = r.getResultCode() == Activity.RESULT_OK && r.getData() != null ? r.getData().getData() : null;
        if (u == null) {
            call.resolve(new JSObject());
            return;
        }
        boolean dura = true;
        try {
            getContext().getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (SecurityException e) {
            dura = false; // ese lugar solo deja escribir una vez
        }
        call.resolve(new JSObject().put("uri", u.toString()).put("nombre", nombre(u)).put("lugar", u.getAuthority()).put("dura", dura));
    }

    private String nombre(Uri u) {
        try (Cursor c = getContext().getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (RuntimeException e) {
            // sin nombre
        }
        return "MusicFees-copia.zip";
    }

    /** Llega en partes: se juntan en un archivo temporal y solo al final se cambia el de destino. */
    @PluginMethod
    public void parte(PluginCall call) {
        try (FileOutputStream o = new FileOutputStream(temporal(), !call.getBoolean("inicio", false))) {
            o.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject("No pude preparar la copia: " + e.getMessage());
        }
    }

    @PluginMethod
    public void terminar(PluginCall call) {
        String uri = call.getString("uri");
        File t = temporal();
        if (uri == null || !t.exists()) {
            call.reject("Falta el archivo de destino.");
            return;
        }
        execute(() -> {
            try (InputStream in = new FileInputStream(t); OutputStream out = getContext().getContentResolver().openOutputStream(Uri.parse(uri), "wt")) {
                if (out == null) throw new IOException("no se pudo abrir");
                byte[] b = new byte[65536];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                out.flush();
                call.resolve(new JSObject().put("bytes", t.length()));
            } catch (IOException | RuntimeException e) {
                call.reject("No pude escribir la copia: " + e.getMessage());
            } finally {
                t.delete();
            }
        });
    }

    private File temporal() {
        return new File(getContext().getCacheDir(), "copia.tmp");
    }
}
