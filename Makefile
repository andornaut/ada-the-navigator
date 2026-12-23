.DEFAULT_GOAL := check

CHECK_TASKS := lint test build
BUILD_OUTPUTS := .cloudflare/output/v1
TEST_OUTPUTS :=
CONTAINER_BUILD_ARGS := NODE_VERSION=$(patsubst v%,%,$(shell cat .nvmrc))
CHECK_ADMISSION := tests/container/admit

# Only ARGS given on the make command line narrows the tests. Make also imports the
# environment, where a stray ARGS would otherwise narrow a full test run.
ifeq ($(origin ARGS),command line)
override ARGS := $(value ARGS)
else
override ARGS :=
endif
export CHECK_TASKS BUILD_OUTPUTS TEST_OUTPUTS ARGS CONTAINER_BUILD_ARGS CHECK_ADMISSION
export CHECK_TIMEOUT_SECONDS CHECK_MEMORY CHECK_SCRATCH_SIZE CHECK_WORK_SIZE CHECK_TMP_SIZE CHECK_NETWORK_LINT CONTAINER_IMAGE

.PHONY: check lint test build typecheck smoke

check lint build typecheck:
	@./tests/container/run $@

# The shell splits ARGS on whitespace, without globbing or quote handling.
test:
	@set -f; ./tests/container/run test $${ARGS}

smoke:
	@./tests/container/run test:boot
