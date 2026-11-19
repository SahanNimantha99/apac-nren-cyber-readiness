// The old overwrite-only sync could change the meaning of saved numeric answers.
// Use the transactional workbook upgrade, which checks every selected label first.
console.error("Use npx tsx scripts/upgrade-workbook.ts for a dry run, then --apply. The old question-only sync is disabled to protect saved answers.");
process.exitCode = 1;
