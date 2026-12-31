import UIKit
import Capacitor
import UniformTypeIdentifiers

@objc(KiyoFilePlugin)
public class KiyoFilePlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "KiyoFilePlugin"
    public let jsName = "KiyoFile"
    public let pluginMethods = ["saveFile", "openFile", "writeToUri", "readFromUri", "pickBackupFolder", "checkUriPermission", "releaseUriPermission"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }
    private enum Mode { case file, folder, export(URL) }
    private var pending: (CAPPluginCall, Mode)?
    private let bookmarks = KiyoKeychain(service: "kiyo.backup-folders")

    override public func load() {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent("KiyoExports", isDirectory: true)
        try? FileManager.default.removeItem(at: root)
    }

    private func present(_ picker: UIDocumentPickerViewController, call: CAPPluginCall, mode: Mode) {
        guard pending == nil, let controller = bridge?.viewController else {
            call.reject("PICKER_UNAVAILABLE"); return
        }
        pending = (call, mode)
        picker.delegate = self
        picker.allowsMultipleSelection = false
        controller.present(picker, animated: true)
    }
    private func safeName(_ value: String) -> Bool {
        !value.isEmpty && value != "." && value != ".." && !value.contains("/") && !value.contains("\\") && !value.contains("\0")
    }
    @objc func openFile(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.present(UIDocumentPickerViewController(forOpeningContentTypes: [.json], asCopy: false), call: call, mode: .file) }
    }
    @objc func pickBackupFolder(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.present(UIDocumentPickerViewController(forOpeningContentTypes: [.folder], asCopy: false), call: call, mode: .folder) }
    }
    @objc func saveFile(_ call: CAPPluginCall) {
        guard let name = call.getString("fileName"), safeName(name), let value = call.getString("data") else { call.reject("INVALID_FILE"); return }
        DispatchQueue.main.async {
            guard self.pending == nil else { call.reject("PICKER_UNAVAILABLE"); return }
            do {
                let root = FileManager.default.temporaryDirectory.appendingPathComponent("KiyoExports", isDirectory: true)
                let directory = root.appendingPathComponent(UUID().uuidString, isDirectory: true)
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
                let temporary = directory.appendingPathComponent(name)
                try Data(value.utf8).write(to: temporary, options: [.atomic, .completeFileProtection])
                self.present(UIDocumentPickerViewController(forExporting: [temporary], asCopy: true), call: call, mode: .export(directory))
            } catch { call.reject("WRITE_FAILED") }
        }
    }
    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        guard let (call, mode) = pending else { return }
        pending = nil
        if case let .export(directory) = mode { try? FileManager.default.removeItem(at: directory) }
        call.resolve(["success": false, "uri": "", "data": "", "cancelled": true])
    }
    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let (call, mode) = pending else { return }
        pending = nil
        guard let url = urls.first else { call.resolve(["success": false, "cancelled": true]); return }
        do {
            switch mode {
            case .export(let directory):
                defer { try? FileManager.default.removeItem(at: directory) }
                call.resolve(["success": true, "uri": url.lastPathComponent, "cancelled": false])
            case .file:
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                var readError: NSError?
                var content: String?
                NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &readError) {
                    content = try? String(contentsOf: $0, encoding: .utf8)
                }
                guard readError == nil, let content else { throw VaultCoreError.inaccessible }
                call.resolve(["success": true, "uri": url.lastPathComponent, "data": content, "cancelled": false])
            case .folder:
                guard url.startAccessingSecurityScopedResource() else { throw VaultCoreError.inaccessible }
                defer { url.stopAccessingSecurityScopedResource() }
                let token = UUID().uuidString
                let bookmark = try url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil)
                try bookmarks.write(bookmark, account: token)
                call.resolve(["success": true, "uri": token, "cancelled": false])
            }
        } catch { call.reject("DOCUMENT_ACCESS_FAILED") }
    }
    private func withFolder<T>(_ token: String, body: (URL) throws -> T) throws -> T {
        guard UUID(uuidString: token) != nil, let bookmark = try bookmarks.read(token) else { throw VaultCoreError.inaccessible }
        var stale = false
        let url = try URL(resolvingBookmarkData: bookmark, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
        guard !stale, url.startAccessingSecurityScopedResource() else { throw VaultCoreError.inaccessible }
        defer { url.stopAccessingSecurityScopedResource() }
        return try body(url)
    }
    @objc func checkUriPermission(_ call: CAPPluginCall) {
        guard let token = call.getString("uri") else { call.resolve(["hasPermission": false]); return }
        do {
            guard UUID(uuidString: token) != nil, try bookmarks.read(token) != nil else {
                call.resolve(["hasPermission": false, "folderAccessible": false]); return
            }
            let exists = try withFolder(token) { FileManager.default.fileExists(atPath: $0.path) }
            call.resolve(["hasPermission": true, "folderAccessible": exists])
        } catch {
            call.resolve(["hasPermission": true, "folderAccessible": false])
        }
    }
    @objc func releaseUriPermission(_ call: CAPPluginCall) {
        guard let token = call.getString("uri"), UUID(uuidString: token) != nil else { call.resolve(); return }
        do { try bookmarks.remove(token); call.resolve() } catch { call.reject("DOCUMENT_ACCESS_FAILED") }
    }
    @objc func readFromUri(_ call: CAPPluginCall) {
        call.resolve(["success": false, "data": ""])
    }
    @objc func writeToUri(_ call: CAPPluginCall) {
        guard let token = call.getString("uri"), let name = call.getString("fileName"), safeName(name),
              let value = call.getString("data"), let bytes = value.data(using: .utf8),
              let envelope = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              envelope["version"] as? Int == 2, envelope["encrypted"] as? Bool == true,
              envelope["protection"] as? String == "pin+backup-password",
              let salt = envelope["salt"] as? String, Data(base64Encoded: salt)?.count == 16,
              let iv = envelope["iv"] as? String, Data(base64Encoded: iv)?.count == 12,
              let ciphertext = envelope["ciphertext"] as? String, (Data(base64Encoded: ciphertext)?.count ?? 0) >= 16,
              Set(envelope.keys).isSubset(of: ["version","encrypted","protection","kdf","salt","iv","ciphertext","passwordSetAt"]) else {
            call.resolve(["success": false, "errorCode": "INVALID_FILE"]); return
        }
        DispatchQueue.global(qos: .utility).async {
            do {
                try self.withFolder(token) { folder in
                    var coordinationError: NSError?
                    var failure: Error?
                    NSFileCoordinator().coordinate(writingItemAt: folder, options: .forMerging, error: &coordinationError) { root in
                        do {
                            let fm = FileManager.default
                            let current = root.appendingPathComponent(name)
                            let stem = String(name.dropLast(name.hasSuffix(".json") ? 5 : 0))
                            let prev1 = root.appendingPathComponent(stem + ".prev1.json")
                            let prev2 = root.appendingPathComponent(stem + ".prev2.json")
                            if call.getBool("rotate") == true {
                                if fm.fileExists(atPath: prev1.path) { try Data(contentsOf: prev1).write(to: prev2, options: .atomic) }
                                if fm.fileExists(atPath: current.path) { try Data(contentsOf: current).write(to: prev1, options: .atomic) }
                            }
                            try bytes.write(to: current, options: .atomic)
                        } catch { failure = error }
                    }
                    if let error = coordinationError { throw error }
                    if let failure { throw failure }
                }
                call.resolve(["success": true])
            } catch { call.resolve(["success": false, "errorCode": "WRITE_FAILED"]) }
        }
    }
}
