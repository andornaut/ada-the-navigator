.DEFAULT_GOAL := check

CHECK_TASKS := lint test build
BUILD_OUTPUTS := .cloudflare/output/v1
TEST_OUTPUTS :=
CHECK_ADMISSION := tests/container/admit
CHECK_SOURCE_IDENTITY := tools/checks.mjs

override TEST_ARGS := $(value TEST_ARGS)
export CHECK_TASKS BUILD_OUTPUTS TEST_OUTPUTS TEST_ARGS CHECK_ADMISSION CHECK_SOURCE_IDENTITY
export CHECK_TIMEOUT_SECONDS CHECK_MEMORY CHECK_SCRATCH_SIZE CHECK_WORK_SIZE CHECK_TMP_SIZE CHECK_NETWORK_LINT CONTAINER_IMAGE

.PHONY: check lint test build typecheck boot-smoke

check lint test build typecheck:
	@./tests/container/run $@

boot-smoke:
	@./tests/container/run test:boot
