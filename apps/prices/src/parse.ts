// The implementation lives in packages/shared so the registry Worker (reader-reported
// prices) parses amounts with the same rules. Re-exported here for the price adapters.
export * from "@baromontres/shared/parse-price";
