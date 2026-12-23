ARG NODE_VERSION=24.24.0

# The source toolchain provides Node, ShellCheck and the non-root check user.
FROM node:${NODE_VERSION}@sha256:2eff7bfe375e165896a9398f15ec98647a1882909c9fb31fca16dd3e1dfe3624 AS toolchain

# keep=true exempts the check images from the host's scheduled Docker image prune.
LABEL keep=true

COPY --from=koalaman/shellcheck:v0.12.0@sha256:58f379f5dc85dd049c9795f66706745f7cf9c8638f5149f4a5b87c0d42de4149 /bin/shellcheck /usr/local/bin/shellcheck

# The digest selects the base image, so this fails when it does not hold the .nvmrc version
# that the Makefile and tools/checks.mjs pass.
ARG NODE_VERSION
RUN test "$(node --version)" = "v${NODE_VERSION}"

RUN install -d -m 0755 -o 19001 -g 19001 /opt/check
USER 19001:19001
ENV HOME=/tmp CI=true WRANGLER_SEND_METRICS=false
WORKDIR /work
ENTRYPOINT []

# The check stage, the default target that make and tools/checks.mjs build on demand: the
# toolchain plus the locked dependencies and the inner dispatcher.
FROM toolchain AS check

WORKDIR /opt/check
COPY --chown=19001:19001 package.json package-lock.json /opt/check/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY --chown=19001:19001 tests/container/check /opt/check/run
COPY --chown=19001:19001 tests/container/check.mjs /opt/check/check.mjs
COPY --chown=19001:19001 tests/container/routine-test-budget.mjs /opt/check/routine-test-budget.mjs
WORKDIR /work
