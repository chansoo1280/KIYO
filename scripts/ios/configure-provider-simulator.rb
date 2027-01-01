# Run only in an isolated macOS simulator checkout. Never run on a device build.
require "xcodeproj"
root = File.expand_path("../..", __dir__)
project_path = File.join(root, "ios", "App", "App.xcodeproj")
project = Xcodeproj::Project.open(project_path)
app = project.targets.find { |t| t.name == "App" } or abort "Missing App target"
provider = project.targets.find { |t| t.name == "CredentialProvider" } or abort "Run configure-test-targets.rb first"
abort "Simulator provider already configured" if app.dependencies.any? { |d| d.target == provider }
group = "group.io.github.chansoo1280.kiyo.simulator"
entitlements = {
  "com.apple.developer.authentication-services.autofill-credential-provider" => true,
  "com.apple.security.application-groups" => [group],
  "keychain-access-groups" => [group],
}
[[app, "App"], [provider, "CredentialProvider"]].each do |target, folder|
  directory = File.join(root, "ios", "App", folder)
  info = File.join(directory, "Info.plist")
  plist = Xcodeproj::Plist.read_from_path(info)
  plist.merge!({ "KiyoSharedVaultEnabled" => true, "KiyoProviderSimulatorOnly" => true,
                 "KiyoAppGroup" => group, "KiyoKeychainGroup" => group })
  # The default is password-only. Only the explicit manual diagnostic can
  # advertise experimental passkeys on a disposable simulator.
  passkeys = ENV["KIYO_SIMULATOR_TEST_PASSKEYS"] == "1"
  plist["KiyoSimulatorPasskeysEnabled"] = passkeys
  capabilities = { "ProvidesPasskeys" => passkeys, "ProvidesPasswords" => true, "ShowsConfigurationUI" => true }
  plist["ASCredentialProviderExtensionCapabilities"] = capabilities
  if folder == "CredentialProvider"
    plist["NSExtension"]["NSExtensionAttributes"] ||= {}
    plist["NSExtension"]["NSExtensionAttributes"]["ASCredentialProviderExtensionCapabilities"] = capabilities
  end
  Xcodeproj::Plist.write_to_path(plist, info)
  Xcodeproj::Plist.write_to_path(entitlements, File.join(directory, "SimulatorProvider.entitlements"))
  target.build_configurations.each do |config|
    config.build_settings["CODE_SIGN_ENTITLEMENTS[sdk=iphonesimulator*]"] = "#{folder}/SimulatorProvider.entitlements"
    config.build_settings["SUPPORTED_PLATFORMS"] = "iphonesimulator"
    config.build_settings["CODE_SIGN_IDENTITY"] = "-"
  end
end
app.add_dependency(provider)
embed = app.new_copy_files_build_phase("Embed Simulator Credential Provider")
embed.dst_subfolder_spec = "13"
embed.add_file_reference(provider.product_reference).settings = { "ATTRIBUTES" => ["CodeSignOnCopy", "RemoveHeadersOnCopy"] }
project.save