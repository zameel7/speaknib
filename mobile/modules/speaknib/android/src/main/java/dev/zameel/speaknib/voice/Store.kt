package dev.zameel.speaknib.voice

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.DigestInputStream
import java.security.MessageDigest
import java.util.zip.GZIPInputStream

private const val REST_MS = 10 * 60_000L

/** The downloaded languages and the chosen one. On disk, because the voice button works while the app is closed. */
internal class Store(context: Context) {
  private val dir = File(context.noBackupFilesDir, "models")
  val prefs = context.getSharedPreferences("speaknib", Context.MODE_PRIVATE)!!

  /** The language to listen for, or when detecting, the one spoken last. */
  val model get() = prefs.getString("model", null)
  val lang get() = prefs.getString("lang", null)

  /** Listen for whichever of the person's languages is spoken. */
  val auto get() = prefs.getBoolean("auto", true) && ready().size > 1

  fun detect() = prefs.edit().putBoolean("auto", true).apply()

  /** Detecting found this one. */
  fun spoke(lang: String) {
    val (model, code) = ready().firstOrNull { it.second == lang } ?: return
    prefs.edit().putString("model", model).putString("lang", code).apply()
  }

  /** What to listen for, for the engine. Null: nothing is downloaded. */
  fun among(): String? {
    val now = this.model to this.lang
    val all = ready()
    val listen = if (auto) all.sortedByDescending { it == now } else all.filter { it == now }
    if (listen.isEmpty()) return null
    return JSONArray(listen.map { (model, lang) -> JSONObject().put("path", file(model).path).put("lang", lang) }).toString()
  }

  fun file(name: String): File {
    require(Regex("[a-z-]+\\.tzf").matches(name)) { "Unknown model: $name" }
    return File(dir, name)
  }

  fun downloaded() = dir.list { _, n -> n.endsWith(".tzf") }?.toList() ?: emptyList()

  /** Every language the person speaks, as model to language, downloaded or not. */
  var languages: List<Pair<String, String>>
    get() = prefs.getString("languages", null)?.lines()?.filter { it.isNotEmpty() }?.map { it.substringBefore('|') to it.substringAfter('|') }
      ?: listOfNotNull(model?.let { m -> lang?.let { m to it } })
    set(all) = prefs.edit().putString("languages", all.joinToString("\n") { "${it.first}|${it.second}" }).apply()

  fun choose(model: String, lang: String) {
    if (model to lang !in languages) languages = languages + (model to lang)
    prefs.edit().putString("model", model).putString("lang", lang).putBoolean("auto", false).apply()
  }

  /** The languages that the button can switch between. */
  fun ready() = languages.filter { file(it.first).isFile }

  fun next() {
    val all = ready()
    if (all.isEmpty()) return
    // after the last one comes detecting
    val at = if (auto) 0 else all.indexOf(this.model to this.lang) + 1
    if (at == all.size) return detect()
    val (model, lang) = all[at]
    choose(model, lang)
  }

  /** How large the voice button is, 1 as drawn. */
  val size get() = prefs.getFloat("size", 1f)

  /** How solid it is while nobody talks. */
  val opacity get() = prefs.getFloat("opacity", 1f)

  fun setButton(size: Float, opacity: Float) = prefs.edit().putFloat("size", size.coerceIn(0.6f, 1.4f)).putFloat("opacity", opacity.coerceIn(0.3f, 1f)).apply()

  /** The button stays away until then, in ms since 1970. */
  val restUntil get() = prefs.getLong("restUntil", 0)
  val resting get() = System.currentTimeMillis().let { restUntil > it && restUntil <= it + REST_MS }

  fun rest(on: Boolean) = prefs.edit().putLong("restUntil", if (on) System.currentTimeMillis() + REST_MS else 0).apply()

  /** Writes to a temporary file first, so a broken download never stays under the real name. */
  fun download(name: String, url: String, size: Long, sha256: String, progress: (Float) -> Unit) {
    val target = file(name)
    dir.mkdirs()
    val gz = File(dir, "$name.gz")
    val raw = File(dir, "$name.part")
    val http = URL(url).openConnection() as HttpURLConnection
    try {
      http.connectTimeout = 15_000
      http.readTimeout = 30_000
      if (http.responseCode != 200) throw IOException("Download failed: the server answered ${http.responseCode}.")
      val digest = MessageDigest.getInstance("SHA-256")
      DigestInputStream(http.inputStream, digest).use { from ->
        gz.outputStream().use { to ->
          val buf = ByteArray(256 shl 10)
          var done = 0L
          var shown = 0L
          while (true) {
            val n = from.read(buf)
            if (n < 0) break
            to.write(buf, 0, n)
            done += n
            if (done > size) break
            if (done - shown > size / 100) {
              shown = done
              progress(done.toFloat() / size)
            }
          }
        }
      }
      if (digest.digest().joinToString("") { "%02x".format(it) } != sha256) throw IOException("The download is damaged. Try again.")
      GZIPInputStream(gz.inputStream()).use { from -> raw.outputStream().use { from.copyTo(it) } }
      if (!raw.renameTo(target)) throw IOException("Could not save the language.")
    } finally {
      http.disconnect()
      gz.delete()
      raw.delete()
    }
  }
}
