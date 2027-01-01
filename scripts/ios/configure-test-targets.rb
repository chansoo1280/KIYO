require "xcodeproj"

root = File.expand_path("../..", __dir__)
project_path = File.join(root, "ios", "App", "App.xcodeproj")
project = Xcodeproj::Project.open(project_path)
app = project.targets.find { |target| target.name == "App" } or abort "Missing App target"
# Simulator E2E alone exposes a local Documents destination to the system Files picker.
# The encrypted vault remains in ApplicationSupport; no production Info.plist changes.
if ENV["KIYO_SIMULATOR_TEST_FILESHARING"] == "1"
  info = File.join(root, "ios", "App", "App", "Info.plist")
  plist = Xcodeproj::Plist.read_from_path(info)
  plist["UIFileSharingEnabled"] = true
  plist["LSSupportsOpeningDocumentsInPlace"] = true
  Xcodeproj::Plist.write_to_path(plist, info)
  app.build_configurations.each { |config| config.build_settings["SUPPORTED_PLATFORMS"] = "iphonesimulator" }
end
group = project.main_group.find_subpath("App")
names = ["VaultCore.swift", "CredentialCore.swift"]
shared = names.map { |name| group.files.find { |file| file.path == name } or abort "Missing #{name}" }

def configuration(target, id)
  target.build_configurations.each do |config|
    config.build_settings.merge!({
      "PRODUCT_BUNDLE_IDENTIFIER" => id,
      "PRODUCT_NAME" => target.name,
      "IPHONEOS_DEPLOYMENT_TARGET" => "17.0",
      "SWIFT_VERSION" => "5.0",
      "TARGETED_DEVICE_FAMILY" => "1,2",
      "GENERATE_INFOPLIST_FILE" => "YES",
      "CODE_SIGNING_REQUIRED" => "NO",
      "MARKETING_VERSION" => "1.1.0",
      "CURRENT_PROJECT_VERSION" => "1",
    })
  end
end

unless project.targets.any? { |target| target.name == "VaultCoreTests" }
  core = project.new_target(:unit_test_bundle, "VaultCoreTests", :ios, "17.0")
  configuration(core, "io.github.chansoo1280.kiyo.coretests")
  # Actual Keychain APIs require the app-hosted process entitlement, not a bare xctest.
  core.build_configurations.each do |config|
    config.build_settings["TEST_HOST"] = "$(BUILT_PRODUCTS_DIR)/App.app/App"
    config.build_settings["BUNDLE_LOADER"] = "$(TEST_HOST)"
  end
  core.add_dependency(app)
  tests = project.main_group.new_group("VaultCoreTests", "VaultCoreTests")
  core.add_file_references(shared + [tests.new_file("VaultCoreTests.swift")])
end
unless project.targets.any? { |target| target.name == "KiyoUITests" }
  ui = project.new_target(:ui_test_bundle, "KiyoUITests", :ios, "17.0")
  configuration(ui, "io.github.chansoo1280.kiyo.uitests")
  ui.build_configurations.each do |config|
    config.build_settings["TEST_TARGET_NAME"] = "App"
    config.build_settings["TEST_TARGET_BUNDLE_IDENTIFIER"] = "io.github.chansoo1280.kiyo"
  end
  tests = project.main_group.new_group("KiyoUITests", "KiyoUITests")
  ui.add_file_references([tests.new_file("KiyoUITests.swift")])
  ui.add_dependency(app)
end
unless project.targets.any? { |target| target.name == "CredentialProvider" }
  provider = project.new_target(:app_extension, "CredentialProvider", :ios, "17.0")
  configuration(provider, "io.github.chansoo1280.kiyo.provider")
  provider.build_configurations.each do |config|
    config.build_settings["APPLICATION_EXTENSION_API_ONLY"] = "YES"
    config.build_settings["GENERATE_INFOPLIST_FILE"] = "NO"
    config.build_settings["INFOPLIST_FILE"] = "CredentialProvider/Info.plist"
    config.build_settings["SKIP_INSTALL"] = "YES"
  end
  provider_group = project.main_group.new_group("CredentialProvider", "CredentialProvider")
  provider.add_file_references(shared + [provider_group.new_file("CredentialProviderViewController.swift")])
end

project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.set_launch_target(app)
["VaultCoreTests", "KiyoUITests"].each { |name| scheme.add_test_target(project.targets.find { |target| target.name == name }) }
scheme.save_as(project_path, "KiyoSimulator", true)
