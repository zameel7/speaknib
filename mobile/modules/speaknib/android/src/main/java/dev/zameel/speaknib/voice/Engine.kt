package dev.zameel.speaknib.voice

import android.content.Context
import java.io.File

/** The Rust engine (mobile/engine). A dictation is freed once, and used from one thread at a time. */
internal object Engine {
  init {
    System.loadLibrary("speaknib")
  }

  private var handle = 0L

  /** The one engine of the app. What it remembers is on disk, where no backup takes it. */
  @Synchronized
  fun of(context: Context): Long {
    if (handle == 0L) handle = open(File(context.noBackupFilesDir, "words").path)
    return handle
  }

  @JvmStatic private external fun open(dir: String): Long

  /** Frees the models that no dictation uses. */
  @JvmStatic external fun rest(engine: Long)

  /** "words", "names", "settings", "said" and "stats", as JSON. */
  @JvmStatic external fun read(engine: Long, name: String): String
  @JvmStatic external fun write(engine: Long, name: String, json: String)
  @JvmStatic external fun forget(engine: Long, at: Long)

  /** [among]: a list of {"path","lang"}, the one spoken last first. */
  @JvmStatic external fun start(engine: Long, among: String): Long

  /** Takes the first [n] samples (16 kHz) and returns the text so far. */
  @JvmStatic external fun push(dictation: Long, pcm: FloatArray, n: Int): String

  /** [end]: {"app","search","private","at","day"}. Gives {"text","lang"}. */
  @JvmStatic external fun finish(dictation: Long, end: String): String
  @JvmStatic external fun free(dictation: Long)
}
