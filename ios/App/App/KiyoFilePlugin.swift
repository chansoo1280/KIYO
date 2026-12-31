import UIKit
import Capacitor
import UniformTypeIdentifiers

@objc(KiyoFilePlugin)
public class KiyoFilePlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
    public let identifier = "KiyoFilePlugin"
    public let jsName = "KiyoFile"
    public let pluginMethods: [CAPPluginMethod] = ["saveFile", "openFile", "writeToUri", "readFromUri", "pickBackupFolder", "checkUriPermission", "releaseUriPermission"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)! }
    private enum Mode { case file, folder, export(URL) }
    private var pending: (CAPPluginCall, Mode)?
    private weak var activePicker: UIDocumentPickerViewController?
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
        activePicker = picker
        picker.delegate = self
        picker.allowsMultipleSelection = false
        picker.modalPresentationStyle = .pageSheet
        picker.sheetPresentationController?.prefersGrabberVisible = true
        controller.present(picker, animated: true)
        picker.presentationController?.delegate = self
    }
    private func safeName(_ value: String) -> Bool {
        !value.isEmpty && value != "." && value != ".." && !value.contains("/") && !value.contains("\\") && !value.contains("\0")
    }
    @objc func openFile(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.present(UIDocumentPickerViewController(forOpeningContentTypes: [.json], asCopy: true), call: call, mode: .file) }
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
    // The importer copies the selected item. Remove only that regular file
    // when it is demonstrably inside this app's temporary area or Inbox.
    // Never remove an original file in the user-selected Files location.
    private func discardTemporaryImportCopy(_ url: URL) {
        let fm = FileManager.default
        let temporary = fm.temporaryDirectory
        let inbox = fm.urls(for: .documentDirectory, in: .userDomainMask).first?.appendingPathComponent("Inbox", isDirectory: true)
        let resolved = url.standardizedFileURL.resolvingSymlinksInPath()
        let parts = resolved.pathComponents
        let allowed = [temporary, inbox].compactMap { $0 }.contains { directory in
            let root = directory.standardizedFileURL.resolvingSymlinksInPath().pathComponents
            return parts.count > root.count && Array(parts.prefix(root.count)) == root
        }
        guard allowed, (try? resolved.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true else { return }
        try? fm.removeItem(at: resolved)
    }

    public func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        guard let picker = presentationController.presentedViewController as? UIDocumentPickerViewController else { return }
        documentPickerWasCancelled(picker)
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        guard activePicker === controller, let (call, mode) = pending else { return }
        pending = nil
        activePicker = nil
        if case let .export(directory) = mode { try? FileManager.default.removeItem(at: directory) }
        call.resolve(["success": false, "uri": "", "data": "", "cancelled": true])
    }
    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard activePicker === controller, let (call, mode) = pending else { return }
        pending = nil
        activePicker = nil
        guard let url = urls.first else { call.resolve(["success": false, "cancelled": true]); return }
        do {
            switch mode {
            case .export(let directory):
                defer { try? FileManager.default.removeItem(at: directory) }
                call.resolve(["success": true, "uri": url.lastPathComponent, "cancelled": false])
            case .file:
                defer { discardTemporaryImportCopy(url) }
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
              (try? EncryptedBackupFiles.validate(bytes)) != nil else {
            call.resolve(["success": false, "errorCode": "INVALID_FILE"]); return
        }
        DispatchQueue.global(qos: .utility).async {
            do {
                try self.withFolder(token) { folder in
                    var coordinationError: NSError?
                    var failure: Error?
                    NSFileCoordinator().coordinate(writingItemAt: folder, options: .forMerging, error: &coordinationError) { root in
                        do {
                            try EncryptedBackupFiles.write(bytes, named: name, to: root, rotate: call.getBool("rotate") == true)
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
