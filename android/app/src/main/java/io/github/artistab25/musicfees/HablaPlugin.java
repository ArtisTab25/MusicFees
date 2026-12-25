package io.github.artistab25.musicfees;

import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/** Voz del sistema para la guía hablada: el navegador interno de Android no la trae. El texto no sale del teléfono. */
@CapacitorPlugin(name = "Habla")
public class HablaPlugin extends Plugin {
    private TextToSpeech tts;
    private volatile boolean ready;
    private int n;

    @PluginMethod
    public void prepare(PluginCall call) {
        if (tts != null) {
            call.resolve(state());
            return;
        }
        getActivity().runOnUiThread(() -> tts = new TextToSpeech(getContext(), (status) -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(new Locale("es", "MX"));
                if (r < TextToSpeech.LANG_AVAILABLE) r = tts.setLanguage(new Locale("es"));
                ready = r >= TextToSpeech.LANG_AVAILABLE;
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String id) {}

                    @Override
                    public void onDone(String id) {
                        notifyListeners("done", new JSObject().put("id", id));
                    }

                    @Override
                    public void onError(String id) {
                        notifyListeners("done", new JSObject().put("id", id));
                    }
                });
            }
            call.resolve(state());
        }));
    }

    private JSObject state() {
        return new JSObject().put("ok", ready);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (!ready || text == null || text.isEmpty()) {
            call.reject("Sin voz en español en este teléfono.");
            return;
        }
        String id = String.valueOf(++n);
        tts.setSpeechRate(call.getFloat("rate", 1.1f));
        tts.speak(text.substring(0, Math.min(400, text.length())), TextToSpeech.QUEUE_FLUSH, null, id);
        call.resolve(new JSObject().put("id", id));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) tts.shutdown();
        tts = null;
        ready = false;
    }
}
