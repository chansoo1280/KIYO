package com.kiyo.app.capacitor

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

        // Store call for callback after user picks location
        pendingSaveCall = call

        // Ensure we have context
        val context = getContext() ?: return call.reject("Context is null")

        // Check if running on Android 19+ (API 19+)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.KITKAT) {
            pendingSaveCall = null
            call.reject("SAF requires Android 4.4 (API 19) or higher")
            return
        }

        try {
            // Launch with file name - CreateDocument adds it as EXTRA_TITLE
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
            // Launch with MIME type filter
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
            openDocumentTreeLauncher.launch(null)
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

                // 자동백업은 앱을 다시 켠 뒤에도 써야 하므로 영구 권한이 필요하다.
                // 받지 못하면 재시작 후 쓰기가 실패하므로 폴더 선택을 실패로 돌려준다.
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

                // Write to the URI
                contentResolver.openOutputStream(uri)?.use { outputStream: OutputStream ->
                    outputStream.write(outputString.toByteArray())
                }

                // 일회성 파일(수동 백업)에는 영구 권한을 받지 않는다. 영구 권한은 앱당 개수 제한이 있어
                // 쌓이면 자동백업 폴더 권한을 못 받을 수 있다(docs/specs/auto-backup.md 미결 이슈 5).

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

                // Read from the URI
                val inputStream = contentResolver.openInputStream(uri)
                val outputStream = ByteArrayOutputStream()
                inputStream?.use { input ->
                    input.copyTo(outputStream)
                }
                val fileContent = outputStream.toString("UTF-8")

                // 일회성 파일(복원)에는 영구 권한을 받지 않는다(saveFile과 같은 이유).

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

    /**
     * 자동백업 파일 쓰기.
     *
     * uri가 폴더(트리)이면 그 안의 fileName 파일을 찾아(없으면 만들어) 통째로 덮어쓴다.
     * rotate=true이면 쓰기 전에 이전 세대를 한 칸씩 민다: prev1 → prev2, 현재 → prev1.
     * 이름 변경 대신 내용 복사로 밀어서 rename을 지원하지 않는 provider에서도 동작하고,
     * 새 파일을 쓰다 실패해도 prev1은 온전히 남는다(docs/specs/auto-backup.md 미결 이슈 7).
     */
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
                    put("errorCode", "WRITE_FAILED")
                    put("errorMessage", e.message)
                })
            }
        }
    }

    private fun treeRootDocumentUri(treeUri: Uri): Uri =
        DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri))

    /**
     * 폴더 안의 파일 이름 → 문서 URI.
     * DocumentsProvider는 query의 selection을 무시하고 폴더의 모든 항목을 돌려주므로 이름은 직접 비교한다.
     * (selection에 기대면 폴더의 첫 파일, 예를 들어 다른 볼트의 백업을 덮어쓴다.)
     */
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

    /** source 내용을 폴더 안 targetName 파일에 복사한다(없으면 만든다). children도 갱신한다. */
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

    // "wt": 기존 파일을 비우고 쓴다. "w"는 일부 provider에서 잘리지 않아 이전 내용 꼬리가 남을 수 있다.
    private fun writeDocument(contentResolver: ContentResolver, target: Uri, bytes: ByteArray) {
        val stream = contentResolver.openOutputStream(target, "wt")
            ?: throw IllegalStateException("Could not open $target for writing")
        stream.use { outputStream: OutputStream -> outputStream.write(bytes) }
    }

    /**
     * 자동백업 폴더 권한 확인 (docs/specs/auto-backup.md 미결 이슈 5).
     *
     * - hasPermission: 영구 권한 기록에 이 URI의 쓰기 권한이 있는지. 없으면 앱을 다시 켠 뒤에는 쓸 수 없다.
     * - folderAccessible: 폴더가 실제로 있고 쓸 수 있는지. provider 질의라 클라우드 폴더는 네트워크 문제로
     *   일시적으로 false/null일 수 있으므로, 호출자는 이 값만으로 자동백업을 끄지 않는다.
     *   확인 중 예외가 나면 null.
     */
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

    /** 자동백업을 끄거나 폴더를 바꿀 때 옛 폴더의 영구 권한을 반납한다. 권한이 없어도 실패로 보지 않는다. */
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