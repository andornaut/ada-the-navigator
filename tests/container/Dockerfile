# The source toolchain provides Node, ShellCheck and the non-root check user.
# The scheduled gate uses the prepared image ID in delivery-kit.json and runs its own npm ci.
FROM node:24.23.0@sha256:9a870218441ce75f25e49dff2ab2a8eefd47004b77da810b4b51986adf4cffcc AS toolchain

# keep=true exempts the delivery gate image from the host's scheduled Docker image prune.
LABEL keep=true

COPY --from=koalaman/shellcheck:v0.11.0@sha256:61862eba1fcf09a484ebcc6feea46f1782532571a34ed51fedf90dd25f925a8d /bin/shellcheck /usr/local/bin/shellcheck

RUN install -d -m 0755 -o 19001 -g 19001 /opt/check
USER 19001:19001
ENV HOME=/tmp CI=true WRANGLER_SEND_METRICS=false
WORKDIR /work
ENTRYPOINT []

# The check stage, the default target that make and tools/checks.mjs build on demand: the
# toolchain plus the locked dependencies and the inner dispatcher. delivery-kit.json never names it.
FROM toolchain AS check

WORKDIR /opt/check
COPY --chown=19001:19001 package.json package-lock.json /opt/check/
# The candidate game-kit archive the lockfile pins by file: path.
COPY --chown=19001:19001 vendor/game-kit-0.134.0.tgz /opt/check/vendor/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY --chown=19001:19001 tests/container/check /opt/check/run
COPY --chown=19001:19001 tests/container/check.mjs /opt/check/check.mjs
COPY --chown=19001:19001 tests/container/sourceIdentity.mjs /opt/check/sourceIdentity.mjs
WORKDIR /work
