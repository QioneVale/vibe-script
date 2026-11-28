package com.qionevale.vibescript;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FileToolsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
