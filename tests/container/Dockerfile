ARG NODE_VERSION=26.15.1

# The source toolchain provides Node, ShellCheck and the non-root check user.
FROM node:${NODE_VERSION}-bookworm@sha256:46b1474ea201f33d5e7e48161021d9951de265d886ec0e638ebfb430ac3e84be AS toolchain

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
