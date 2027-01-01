# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# Public upstream image index digests (linux/amd64 is selected by the runner).
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS node
FROM eclipse-temurin:21-jdk-noble@sha256:94b1944cddd1829ecf6adec6f7b0dd9eb8727320d91309cf053ee9429baf5630
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm && \
    ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx && \
    apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl unzip git python3 binutils libstdc++6 libc6 libgcc-s1 \
    && rm -rf /var/lib/apt/lists/*
ENV ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    GRADLE_USER_HOME=/cache/gradle \
    npm_config_cache=/cache/npm
ENV PATH="/opt/android-sdk/cmdline-tools/19.0/bin:/opt/android-sdk/platform-tools:/opt/android-sdk/build-tools/36.0.0:${PATH}"
# Google's repository2-3.xml cmdline-tools;19.0 Linux archive, official SHA-1.
RUN mkdir -p "$ANDROID_HOME/cmdline-tools" && \
    curl --fail --silent --show-error --location --retry 3 \
      https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip -o /tmp/sdk-tools.zip && \
    echo '5fdcc763663eefb86a5b8879697aa6088b041e70  /tmp/sdk-tools.zip' | sha1sum -c - && \
    unzip -q /tmp/sdk-tools.zip -d "$ANDROID_HOME/cmdline-tools" && \
    mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/19.0" && \
    rm /tmp/sdk-tools.zip && \
    yes | sdkmanager --licenses >/dev/null && \
    sdkmanager 'platforms;android-36' 'build-tools;35.0.0' 'build-tools;36.0.0' 'platform-tools' && \
    node --version && java -version && sdkmanager --list_installed
WORKDIR /workspace
COPY check.sh /usr/local/bin/kiyo-ci-check
ENTRYPOINT ["/bin/bash", "/usr/local/bin/kiyo-ci-check"]
