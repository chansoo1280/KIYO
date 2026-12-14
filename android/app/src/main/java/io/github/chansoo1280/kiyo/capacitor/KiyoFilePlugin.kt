package io.github.chansoo1280.kiyo.capacitor

import android.app.Activity
import android.content.ContentResolver
import android.content.Intent
import android.database.DatabaseUtils
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import android.util.Log
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.io.ByteArrayOutputStream
import java.io.OutputStream

@CapacitorPlugin(name = "KiyoFile")
class KiyoFilePlugin : Plugin() {

    companion object {
        private const val TAG = "KiyoFilePlugin"
        private const val MIME_TYPE = "application/json"
    }

    private var pendingSaveCall: PluginCall? = null
    private var pendingOpenCall: PluginCall? = null
    private var pendingPickFolderCall: PluginCall? = null

    private lateinit var createDocumentLauncher: ActivityResultLauncher<String>
    private lateinit var openDocumentLauncher: ActivityResultLauncher<Array<String>>
    private lateinit var openDocumentTreeLauncher: ActivityResultLauncher<Uri?>

    override fun load() {
        super.load()
        val activity = getActivity() ?: return
        val fragmentActivity = activity as FragmentActivity

        createDocumentLauncher = fragmentActivity.registerForActivityResult(
            ActivityResultContracts.CreateDocument()
        ) { uri: Uri? ->
            handleCreateDocumentResult(uri)
        }

        openDocumentLauncher = fragmentActivity.registerForActivityResult(
            ActivityResultContracts.OpenDocument()
        ) { uri: Uri? ->
            handleOpenDocumentResult(uri)
        }

        openDocumentTreeLauncher = fragmentActivity.registerForActivityResult(
            ActivityResultContracts.OpenDocumentTree()
        ) { uri: Uri? ->
            handlePickBackupFolderResult(uri)
        }
    }

    @PluginMethod
    fun saveFile(call: PluginCall) {
        val fileName = call.getString("fileName") ?: "kiyo-backup.json"

        pendingSaveCall = call

        val context = getContext() ?: return call.reject("Context is null")

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.KITKAT) {
            pendingSaveCall = null
            call.reject("SAF requires Android 4.4 (API 19) or higher")
            return
        }

        try {
            createDocumentLauncher.launch(fileName)
        } catch (e: Exception) {
            pendingSaveCall = null
            Log.e(TAG, "Error starting save file activity", e)
            call.reject("Failed to start file save: ${e.message}")
        }
    }

    @PluginMethod
    fun openFile(call: PluginCall) {
        pendingOpenCall = call

        val context = getContext() ?: return call.reject("Context is null")

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.KITKAT) {
            pendingOpenCall = null
            call.reject("SAF requires Android 4.4 (API 19) or higher")
            return
        }

        try {
            openDocumentLauncher.launch(arrayOf(MIME_TYPE))
        } catch (e: Exception) {
            pendingOpenCall = null
            Log.e(TAG, "Error starting open file activity", e)
            call.reject("Failed to open file: ${e.message}")
        }
    }

    @PluginMethod
    fun pickBackupFolder(call: PluginCall) {
        pendingPickFolderCall = call

        val context = getContext() ?: return call.reject("Context is null")

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.KITKAT) {
            pendingPickFolderCall = null
            call.reject("SAF requires Android 4.4 (API 19) or higher")
            return
        }

        try {
            // 폴더 선택 화면을 Documents에서 연다. 시작 위치를 정하지 않으면 안드로이드 버전·직전 사용에 따라
            // 저장소 최상위처럼 고를 수 없는 폴더("이 폴더는 사용할 수 없음")에서 열리기도 한다.
            openDocumentTreeLauncher.launch(
                DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Documents"),
            )
        } catch (e: Exception) {
            pendingPickFolderCall = null
            Log.e(TAG, "Error starting pick folder activity", e)
            call.reject("Failed to pick folder: ${e.message}")
        }
    }

    private fun handlePickBackupFolderResult(uri: Uri?) {
        val call = pendingPickFolderCall ?: return
        pendingPickFolderCall = null

        if (uri == null) {
            call.resolve(JSObject().apply {
                put("success", false)
                put("cancelled", true)
            })
            return
        }

        val context = getContext() ?: return call.reject("Context is null")

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val contentResolver: ContentResolver = context.contentResolver

                val takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                try {
                    contentResolver.takePersistableUriPermission(uri, takeFlags)
                    Log.d(TAG, "Persisted URI permission for backup folder: $uri")
                } catch (e: SecurityException) {
                    Log.w(TAG, "Could not persist URI permission: ${e.message}")
                    call.resolve(JSObject().apply {
                        put("success", false)
                        put("errorCode", "PERSIST_FAILED")
                        put("errorMessage", e.message)
                    })
                    return@launch
                }

                call.resolve(JSObject().apply {
                    put("success", true)
                    put("uri", uri.toString())
                })
            } catch (e: Exception) {
                Log.e(TAG, "Error picking backup folder", e)
                call.reject("Failed to pick backup folder: ${e.message}")
            }
        }
    }

    private fun handleCreateDocumentResult(uri: Uri?) {
        val call = pendingSaveCall ?: return
        pendingSaveCall = null

        if (uri == null) {
            call.resolve(JSObject().apply {
                put("success", false)
                put("cancelled", true)
            })
            return
        }

        val context = getContext() ?: return call.reject("Context is null")

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val outputString = call.getString("data") ?: ""
                val contentResolver: ContentResolver = context.contentResolver

                contentResolver.openOutputStream(uri)?.use { outputStream: OutputStream ->
                    outputStream.write(outputString.toByteArray())
                }

                call.resolve(JSObject().apply {
                    put("success", true)
                    put("uri", uri.toString())
                })
            } catch (e: Exception) {
                Log.e(TAG, "Error saving file", e)
                call.reject("Failed to save file: ${e.message}")
            }
        }
    }

    private fun handleOpenDocumentResult(uri: Uri?) {
        val call = pendingOpenCall ?: return
        pendingOpenCall = null

        if (uri == null) {
            call.resolve(JSObject().apply {
                put("success", false)
                put("cancelled", true)
            })
            return
        }

        val context = getContext() ?: return call.reject("Context is null")

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val contentResolver: ContentResolver = context.contentResolver

                val inputStream = contentResolver.openInputStream(uri)
                val outputStream = ByteArrayOutputStream()
                inputStream?.use { input ->
                    input.copyTo(outputStream)
                }
                val fileContent = outputStream.toString("UTF-8")

                call.resolve(JSObject().apply {
                    put("success", true)
                    put("uri", uri.toString())
                    put("data", fileContent)
                })
            } catch (e: Exception) {
                Log.e(TAG, "Error opening file", e)
                call.reject("Failed to open file: ${e.message}")
            }
        }
    }

    @PluginMethod
    fun writeToUri(call: PluginCall) {
        val uriString = call.getString("uri") ?: return call.reject("URI is required")
        val data = call.getString("data") ?: return call.reject("Data is required")
        val fileName = call.getString("fileName")
        val rotate = call.getBoolean("rotate", false) ?: false

        Log.i(TAG, "writeToUri called: uri=$uriString dataLen=${data.length} fileName=$fileName rotate=$rotate")

        val uri = Uri.parse(uriString)
        val context = getContext() ?: return call.reject("Context is null")

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val contentResolver: ContentResolver = context.contentResolver

                val targetUri: Uri
                if (DocumentsContract.isTreeUri(uri)) {
                    val displayName = fileName?.takeIf { it.isNotBlank() } ?: "kiyo-autobackup-latest.json"
                    val children = listChildFiles(contentResolver, uri)

                    // 참고: docs/specs/auto-backup.md 10장 #7
                    if (rotate) {
                        val stem = displayName.removeSuffix(".json")
                        val prev1 = "$stem.prev1.json"
                        val prev2 = "$stem.prev2.json"
                        children[prev1]?.let { copyDocument(contentResolver, uri, children, it, prev2) }
                        children[displayName]?.let { copyDocument(contentResolver, uri, children, it, prev1) }
                        Log.i(TAG, "writeToUri rotated generations for $displayName")
                    }

                    val existingUri = children[displayName]
                    val createdUri = existingUri ?: DocumentsContract.createDocument(
                        contentResolver,
                        treeRootDocumentUri(uri),
                        MIME_TYPE,
                        displayName,
                    )
                    if (createdUri == null) {
                        call.resolve(JSObject().apply {
                            put("success", false)
                            put("errorCode", "WRITE_FAILED")
                            put("errorMessage", "Failed to create document in backup folder")
                        })
                        return@launch
                    }
                    targetUri = createdUri
                } else {
                    targetUri = uri
                }

                writeDocument(contentResolver, targetUri, data.toByteArray())

                Log.i(TAG, "writeToUri succeeded: $uriString target=$targetUri")
                call.resolve(JSObject().apply {
                    put("success", true)
                })
            } catch (e: SecurityException) {
                Log.e(TAG, "SecurityException writing to URI - permission may be revoked", e)
                call.resolve(JSObject().apply {
                    put("success", false)
                    put("errorCode", "PERMISSION_REVOKED")
                    put("errorMessage", e.message)
                })
            } catch (e: Exception) {
                Log.e(TAG, "Error writing to URI", e)
                call.resolve(JSObject().apply {
                    put("success", false)
                    put("errorCode", if (isNoSpaceError(e)) "NO_SPACE" else "WRITE_FAILED")
                    put("errorMessage", e.message)
                })
            }
        }
    }

    private fun treeRootDocumentUri(treeUri: Uri): Uri =
        DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri))

    private fun listChildFiles(contentResolver: ContentResolver, treeUri: Uri): MutableMap<String, Uri> {
        val treeDocId = DocumentsContract.getTreeDocumentId(treeUri)
        val childUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, treeDocId)
        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
        )
        val result = mutableMapOf<String, Uri>()
        contentResolver.query(childUri, projection, null, null, null)?.use { cursor ->
            while (cursor.moveToNext()) {
                val name = cursor.getString(1) ?: continue
                if (cursor.getString(2) == DocumentsContract.Document.MIME_TYPE_DIR) continue
                if (!result.containsKey(name)) {
                    result[name] = DocumentsContract.buildDocumentUriUsingTree(treeUri, cursor.getString(0))
                }
            }
        }
        return result
    }

    private fun copyDocument(
        contentResolver: ContentResolver,
        treeUri: Uri,
        children: MutableMap<String, Uri>,
        source: Uri,
        targetName: String,
    ) {
        val bytes = contentResolver.openInputStream(source)?.use { it.readBytes() } ?: return
        val target = children[targetName]
            ?: DocumentsContract.createDocument(contentResolver, treeRootDocumentUri(treeUri), MIME_TYPE, targetName)
            ?: throw IllegalStateException("Failed to create $targetName in backup folder")
        children[targetName] = target
        writeDocument(contentResolver, target, bytes)
    }

    private fun writeDocument(contentResolver: ContentResolver, target: Uri, bytes: ByteArray) {
        val stream = contentResolver.openOutputStream(target, "wt")
            ?: throw IllegalStateException("Could not open $target for writing")
        stream.use { outputStream: OutputStream -> outputStream.write(bytes) }
    }

    @PluginMethod
    fun checkUriPermission(call: PluginCall) {
        val uriString = call.getString("uri") ?: return call.reject("URI is required")
        val uri = Uri.parse(uriString)
        val context = getContext() ?: return call.reject("Context is null")

        CoroutineScope(Dispatchers.IO).launch {
            val contentResolver = context.contentResolver
            val hasPermission = contentResolver.persistedUriPermissions.any {
                it.uri == uri && it.isWritePermission
            }
            var folderAccessible: Boolean? = null
            if (hasPermission) {
                folderAccessible = try {
                    if (DocumentsContract.isTreeUri(uri)) isTreeFolderWritable(contentResolver, uri) else true
                } catch (e: Exception) {
                    Log.w(TAG, "checkUriPermission: folder query failed: ${e.message}")
                    null
                }
            }
            Log.i(TAG, "checkUriPermission: uri=$uriString hasPermission=$hasPermission folderAccessible=$folderAccessible")
            call.resolve(JSObject().apply {
                put("hasPermission", hasPermission)
                put("folderAccessible", folderAccessible)
            })
        }
    }

    private fun isTreeFolderWritable(contentResolver: ContentResolver, treeUri: Uri): Boolean {
        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_FLAGS,
        )
        contentResolver.query(treeRootDocumentUri(treeUri), projection, null, null, null)?.use { cursor ->
            if (!cursor.moveToFirst()) return false
            val isDir = cursor.getString(0) == DocumentsContract.Document.MIME_TYPE_DIR
            val flags = cursor.getInt(1)
            return isDir && (flags and DocumentsContract.Document.FLAG_DIR_SUPPORTS_CREATE) != 0
        }
        return false
    }

    @PluginMethod
    fun releaseUriPermission(call: PluginCall) {
        val uriString = call.getString("uri") ?: return call.reject("URI is required")
        val context = getContext() ?: return call.reject("Context is null")
        try {
            context.contentResolver.releasePersistableUriPermission(
                Uri.parse(uriString),
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
            )
            Log.i(TAG, "releaseUriPermission: $uriString")
        } catch (e: SecurityException) {
            Log.w(TAG, "releaseUriPermission: no persisted permission for $uriString")
        }
        call.resolve()
    }

    @PluginMethod
    fun readFromUri(call: PluginCall) {
        val uriString = call.getString("uri") ?: return call.reject("URI is required")

        val uri = Uri.parse(uriString)
        val context = getContext() ?: return call.reject("Context is null")

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val contentResolver: ContentResolver = context.contentResolver
                val inputStream = contentResolver.openInputStream(uri)
                val outputStream = ByteArrayOutputStream()
                inputStream?.use { input ->
                    input.copyTo(outputStream)
                }
                val fileContent = outputStream.toString("UTF-8")

                call.resolve(JSObject().apply {
                    put("success", true)
                    put("data", fileContent)
                })
            } catch (e: Exception) {
                Log.e(TAG, "Error reading from URI", e)
                call.reject("Failed to read from URI: ${e.message}")
            }
        }
    }
}