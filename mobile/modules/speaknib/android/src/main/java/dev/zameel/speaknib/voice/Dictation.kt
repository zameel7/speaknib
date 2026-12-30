package dev.zameel.speaknib.voice

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.SystemClock
import android.util.Log
import java.util.TimeZone
import kotlin.concurrent.thread
import kotlin.math.abs
import org.json.JSONObject

private const val RATE = 16_000

/** Audio kept after the stop: people tap on their last syllable. */
private const val TAIL_MS = 250L

/** One dictation, from tap to text, on its own thread. The callbacks come on that thread. */
internal class Dictation(
  private val engine: Long,
  private val among: String,
  private val place: Place,
  private val heard: (text: String, level: Float) -> Unit,
  private val done: (Result) -> Unit,
) {
  sealed interface Result {
    class Text(val text: String, val lang: String) : Result
    class Failed(val why: String?) : Result
    data object Silent : Result
    data object Cancelled : Result
  }

  @Volatile private var stopAt = Long.MAX_VALUE
  @Volatile private var cancelled = false

  fun stop() {
    stopAt = SystemClock.elapsedRealtime() + TAIL_MS
  }

  fun cancel() {
    cancelled = true
  }

  init {
    thread(name = "dictation") {
      done(try { run() } catch (e: Exception) { Result.Failed(e.message) })
    }
  }

  @SuppressLint("MissingPermission") // checked before the start
  private fun run(): Result {
    // 10 s of room: the microphone opens before the model loads, so the first words are not lost
    val mic = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT, RATE * 4 * 10)
    var session = 0L
    try {
      check(mic.state == AudioRecord.STATE_INITIALIZED) { "The microphone could not be opened." }
      mic.startRecording()
      session = Engine.start(engine, among)
      val buf = FloatArray(RATE / 10)
      var peak = 0f
      var samples = 0L
      var busy = 0L
      while (!cancelled && SystemClock.elapsedRealtime() < stopAt) {
        val n = mic.read(buf, 0, buf.size, AudioRecord.READ_BLOCKING)
        check(n >= 0) { "The microphone stopped ($n)." }
        val level = (0 until n).maxOfOrNull { abs(buf[it]) } ?: 0f
        peak = maxOf(peak, level)
        val from = SystemClock.elapsedRealtime()
        val text = Engine.push(session, buf, n)
        busy += SystemClock.elapsedRealtime() - from
        samples += n
        heard(text, level)
      }
      mic.stop()
      if (cancelled) return Result.Cancelled
      // a microphone always has some noise: exact zeros mean the system withheld it
      if (peak == 0f) return Result.Silent
      val from = SystemClock.elapsedRealtime()
      val now = System.currentTimeMillis()
      val day = Math.floorDiv(now + TimeZone.getDefault().getOffset(now), 86_400_000L)
      val end = JSONObject().put("app", place.app).put("search", place.search).put("private", place.private).put("at", now).put("day", day)
      val said = JSONObject(Engine.finish(session, end.toString()))
      // times only, never what was said
      Log.i("Speaknib", "audio ${samples * 1000 / RATE} ms, recognized in $busy ms, finished in ${SystemClock.elapsedRealtime() - from} ms")
      return if (cancelled) Result.Cancelled else Result.Text(said.getString("text"), said.getString("lang"))
    } finally {
      mic.release()
      if (session != 0L) Engine.free(session)
    }
  }
}
