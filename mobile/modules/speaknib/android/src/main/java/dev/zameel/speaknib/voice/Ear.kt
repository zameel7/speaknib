package dev.zameel.speaknib.voice

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import kotlin.concurrent.thread
import kotlin.math.abs

/** Only how loud it is, for the microphone step of the welcome. Keeps no sound. */
internal class Ear(private val heard: (Float) -> Unit) {
  @Volatile private var on = true

  init {
    thread(name = "ear") { listen() }
  }

  fun stop() {
    on = false
  }

  @SuppressLint("MissingPermission") // checked before the start
  private fun listen() {
    val rate = 16_000
    val mic = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT, rate * 4)
    try {
      if (mic.state != AudioRecord.STATE_INITIALIZED) return
      mic.startRecording()
      val buf = FloatArray(rate / 25)
      while (on) {
        val n = mic.read(buf, 0, buf.size, AudioRecord.READ_BLOCKING)
        if (n < 0) return
        if (on) heard((0 until n).maxOfOrNull { abs(buf[it]) } ?: 0f)
      }
    } finally {
      mic.release()
    }
  }
}
