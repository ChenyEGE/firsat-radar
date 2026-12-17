package com.firsatradar.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/** Telefon yeniden başladığında arka plan bildirim servisini yeniden başlatır. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            SharedPreferences prefs = context.getSharedPreferences("firsat", Context.MODE_PRIVATE);
            if (prefs.getBoolean("notifyEnabled", true)) {
                NotifyService.start(context);
            }
        } catch (Exception ignored) {
        }
    }
}
