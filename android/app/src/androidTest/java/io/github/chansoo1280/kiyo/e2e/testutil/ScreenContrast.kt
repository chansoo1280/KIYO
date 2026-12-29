package io.github.chansoo1280.kiyo.e2e.testutil

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect

object ScreenContrast {

    fun between(screen: Bitmap, region: Rect): Double {
        val luminances = (region.top until region.bottom).flatMap { y ->
            (region.left until region.right).map { x -> Color.luminance(screen.getPixel(x, y)) }
        }
        return (luminances.max() + 0.05) / (luminances.min() + 0.05)
    }
}
