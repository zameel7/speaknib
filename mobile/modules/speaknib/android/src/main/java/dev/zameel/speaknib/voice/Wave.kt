package dev.zameel.speaknib.voice

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.os.SystemClock
import android.view.View
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * The voice: bars in three tones around a middle line. The dark ones follow the voice, the paler ones follow later and
 * fall slower, like an echo. Drawn by Rabeeh T A for his Speaknib for Android.
 */
internal class Wave(context: Context) : View(context) {
  /** From the voice, 0 to 1. Null: nobody is talking any more, and the words are being written. */
  var level: Float? = 0f

  private val echo = FloatArray(3)
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private var last = 0L
  private var time = 0f

  fun quiet() {
    level = 0f
    echo.fill(0f)
  }

  override fun onDraw(canvas: Canvas) {
    val now = SystemClock.uptimeMillis()
    val dt = if (last == 0L) 0f else ((now - last) / 1000f).coerceAtMost(0.1f)
    last = now
    time += dt
    val to = level ?: 0f
    for (i in 0..2) echo[i] += (to - echo[i]) * (1 - exp(-dt * (if (to > echo[i]) RISE else FALL)[i]))
    val step = width.toFloat() / BARS
    val half = step * 0.28f
    val middle = height / 2f
    for (tone in 0..2) {
      paint.color = TONES[tone]
      for (i in 0 until BARS) {
        val bell = sin(PI * (i + 0.5) / BARS).toFloat().let { it * (0.55f + 0.45f * it) }
        val v = if (level == null) 0.1f + 0.34f * maxOf(0f, sin(time * 7f - i * 0.6f)) * (0.5f + bell / 2)
        else bell * (0.12f + 0.98f * echo[2 - tone] * (0.72f + 0.28f * sin(time * 9f + i * 1.9f + tone)))
        val h = maxOf(half, middle * REACH[tone] * v.coerceIn(0f, 1f))
        val x = (i + 0.5f) * step
        canvas.drawRoundRect(x - half, middle - h, x + half, middle + h, half, half, paint)
      }
    }
    postInvalidateOnAnimation()
  }

  private companion object {
    const val BARS = 11
    val TONES = intArrayOf(0xFFB4CFEE.toInt(), 0xFF6F9DD3.toInt(), 0xFF1D2433.toInt())
    val REACH = floatArrayOf(1f, 0.76f, 0.46f)
    val RISE = floatArrayOf(26f, 13f, 7f)
    val FALL = floatArrayOf(11f, 5f, 2.4f)
  }
}
