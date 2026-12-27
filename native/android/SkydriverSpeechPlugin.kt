package com.skydriver.app;

import android.Manifest
import android.content.Intent
import android.os.Bundle
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

/**
 * Uses Android's own speech recognition first for voice commands.
 * The WebView asks this plugin to start and stop listening; the final text
 * goes back to the web UI and then to the Worker as normal text.
 */
@CapacitorPlugin(
    name = "SkydriverSpeech",
    permissions = [
        Permission(
            alias = "microphone",
            strings = [Manifest.permission.RECORD_AUDIO],
        ),
    ],
)
class SkydriverSpeechPlugin : Plugin() {

    private var recognizer: SpeechRecognizer? = null
    private var pendingCall: PluginCall? = null
    private var cancelRequested = false

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        val result = JSObject()
        result.put("available", SpeechRecognizer.isRecognitionAvailable(context))
        call.resolve(result)
    }

    @PluginMethod
    fun start(call: PluginCall) {
        if (pendingCall != null) {
            call.reject("busy")
            return
        }
        pendingCall = call
        cancelRequested = false
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermissionCallback")
            return
        }
        startRecognition(call)
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        val act = activity
        if (act == null) {
            call.resolve()
            return
        }
        act.runOnUiThread {
            val rec = recognizer
            if (rec != null) {
                try {
                    rec.stopListening()
                } catch (_: Exception) {
                    // The recognizer already ended.
                }
            } else if (pendingCall != null) {
                // stop() arrived while the permission dialog was still open.
                cancelRequested = true
            }
            call.resolve()
        }
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        val act = activity
        if (act == null) {
            call.resolve()
            return
        }
        act.runOnUiThread {
            val pending = pendingCall
            pendingCall = null
            cancelRequested = false
            cancelAndReleaseRecognizer()
            if (pending != null) pending.reject("cancelled")
            call.resolve()
        }
    }

    @PermissionCallback
    private fun micPermissionCallback(call: PluginCall) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            if (pendingCall === call) pendingCall = null
            cancelRequested = false
            call.reject("mic_denied")
            return
        }
        if (cancelRequested) {
            cancelRequested = false
            if (pendingCall === call) pendingCall = null
            call.reject("cancelled")
            return
        }
        startRecognition(call)
    }

    private fun startRecognition(call: PluginCall) {
        val act = activity
        if (act == null) {
            if (pendingCall === call) pendingCall = null
            call.reject("no_activity")
            return
        }
        act.runOnUiThread {
            if (cancelRequested) {
                cancelRequested = false
                if (pendingCall === call) pendingCall = null
                call.reject("cancelled")
                return@runOnUiThread
            }
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                if (pendingCall === call) pendingCall = null
                call.reject("unavailable")
                return@runOnUiThread
            }

            releaseRecognizer()
            val rec = SpeechRecognizer.createSpeechRecognizer(context)
            recognizer = rec
            rec.setRecognitionListener(object : android.speech.RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onPartialResults(partialResults: Bundle?) {}
                override fun onEvent(eventType: Int, params: Bundle?) {}

                override fun onResults(results: Bundle?) {
                    val text = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        ?.trim()
                        .orEmpty()
                    if (text.isEmpty()) fail("no_match") else succeed(text)
                }

                override fun onError(error: Int) {
                    when (error) {
                        SpeechRecognizer.ERROR_NO_MATCH,
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> fail("no_match")
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> fail("mic_denied")
                        SpeechRecognizer.ERROR_NETWORK,
                        SpeechRecognizer.ERROR_NETWORK_TIMEOUT,
                        SpeechRecognizer.ERROR_SERVER -> fail("network")
                        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> fail("busy")
                        else -> fail("speech_failed")
                    }
                }
            })

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }
            try {
                rec.startListening(intent)
            } catch (_: Exception) {
                fail("speech_failed")
            }
        }
    }

    private fun succeed(text: String) {
        val call = pendingCall
        pendingCall = null
        cancelRequested = false
        releaseRecognizer()
        val result = JSObject()
        result.put("text", text)
        call?.resolve(result)
    }

    private fun fail(code: String) {
        val call = pendingCall
        pendingCall = null
        cancelRequested = false
        releaseRecognizer()
        call?.reject(code)
    }

    private fun releaseRecognizer() {
        val rec = recognizer
        recognizer = null
        try {
            rec?.destroy()
        } catch (_: Exception) {
            // Nothing left to release.
        }
    }

    private fun cancelAndReleaseRecognizer() {
        val rec = recognizer
        recognizer = null
        try {
            rec?.cancel()
        } catch (_: Exception) {
            // Nothing left to cancel.
        }
        try {
            rec?.destroy()
        } catch (_: Exception) {
            // Nothing left to release.
        }
    }

    override fun handleOnDestroy() {
        val pending = pendingCall
        pendingCall = null
        cancelRequested = false
        cancelAndReleaseRecognizer()
        pending?.reject("cancelled")
        super.handleOnDestroy()
    }
}
