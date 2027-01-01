package com.suprah.app;

import android.content.Intent;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MeetCallAudio")
public class MeetCallAudioPlugin extends Plugin {
    @PluginMethod
    public void start(PluginCall call) {
        boolean microphone = Boolean.TRUE.equals(call.getBoolean("microphone", false));
        Intent intent = new Intent(getContext(), MeetCallForegroundService.class);
        intent.putExtra(MeetCallForegroundService.EXTRA_MICROPHONE, microphone);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(intent);
        } else {
            getContext().startService(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Intent intent = new Intent(getContext(), MeetCallForegroundService.class);
        getContext().stopService(intent);
        call.resolve();
    }
}
