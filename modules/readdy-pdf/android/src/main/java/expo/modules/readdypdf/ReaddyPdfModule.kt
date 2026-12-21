package expo.modules.readdypdf

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** No picture is larger than this many pixels, however large the figure is on its page. */
private const val MAX_PIXELS = 6_000_000.0
private const val JPEG_QUALITY = 92

/**
 * Draws a part of a PDF page as a picture, with Android's own PdfRenderer.
 * The part is drawn straight at the size asked for, so a figure is as sharp
 * as its picture is wide: the page is never drawn small and enlarged.
 */
class ReaddyPdfModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ReaddyPdf")

    /**
     * `left`, `top`, `right` and `bottom` are shares of the page, counted
     * from its top left corner. Returns the URI of a JPEG in the cache folder.
     */
    AsyncFunction("drawRegion") { uri: String, page: Int, left: Double, top: Double, right: Double, bottom: Double, widthPx: Int ->
      val context = appContext.reactContext
        ?: throw CodedException("ERR_PDF_CONTEXT", "The app is not ready", null)
      val descriptor = open(context, uri)
        ?: throw CodedException("ERR_PDF_OPEN", "The file cannot be opened", null)
      try {
        val renderer = PdfRenderer(descriptor)
        try {
          if (page < 0 || page >= renderer.pageCount) {
            throw CodedException("ERR_PDF_PAGE", "The file has no page $page", null)
          }
          val opened = renderer.openPage(page)
          try {
            drawPart(context, opened, left, top, right, bottom, widthPx)
          } finally {
            opened.close()
          }
        } finally {
          renderer.close()
        }
      } finally {
        try {
          descriptor.close()
        } catch (ignored: Exception) {
          // PdfRenderer may have closed it already.
        }
      }
    }
  }

  private fun open(context: Context, uri: String): ParcelFileDescriptor? {
    if (uri.startsWith("/")) {
      return ParcelFileDescriptor.open(File(uri), ParcelFileDescriptor.MODE_READ_ONLY)
    }
    val parsed = Uri.parse(uri)
    if (parsed.scheme == "content") {
      return context.contentResolver.openFileDescriptor(parsed, "r")
    }
    val path = parsed.path ?: return null
    return ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY)
  }

  private fun drawPart(
    context: Context,
    page: PdfRenderer.Page,
    left: Double,
    top: Double,
    right: Double,
    bottom: Double,
    widthPx: Int
  ): String {
    val partWidth = (right - left) * page.width
    val partHeight = (bottom - top) * page.height
    if (partWidth <= 0 || partHeight <= 0 || widthPx <= 0) {
      throw CodedException("ERR_PDF_PART", "There is nothing to draw", null)
    }
    var scale = widthPx / partWidth
    if (partWidth * scale * partHeight * scale > MAX_PIXELS) {
      scale = sqrt(MAX_PIXELS / (partWidth * partHeight))
    }
    val width = max(1, (partWidth * scale).roundToInt())
    val height = max(1, (partHeight * scale).roundToInt())
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    try {
      bitmap.eraseColor(Color.WHITE)
      val matrix = Matrix()
      matrix.setScale(scale.toFloat(), scale.toFloat())
      matrix.postTranslate(
        (-left * page.width * scale).toFloat(),
        (-top * page.height * scale).toFloat()
      )
      page.render(bitmap, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      val file = File.createTempFile("figure-", ".jpg", context.cacheDir)
      FileOutputStream(file).use { out ->
        bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, out)
        out.flush()
      }
      return Uri.fromFile(file).toString()
    } finally {
      bitmap.recycle()
    }
  }
}
