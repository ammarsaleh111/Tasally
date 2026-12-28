import test from "node:test";
import assert from "node:assert/strict";
import {
  extractAmount,
  extractExternalTxId,
  isAllowedSender,
  normalizeDigits,
  parsePaymentMessage,
} from "../src/lib/payments/parser";
import { formatPiastersToEgp } from "../src/lib/payments/constants";

test("normalizeDigits converts Arabic-Indic and Eastern Arabic digits and decimal separator", () => {
  assert.equal(normalizeDigits("٣٢.٠٧"), "32.07");
  assert.equal(normalizeDigits("٣٢٫١٥"), "32.15");
  assert.equal(normalizeDigits("۰۱۲۳۴۵۶۷۸۹"), "0123456789");
});

test("isAllowedSender validates default VF-Cash and InstaPay senders and custom overrides", () => {
  assert.equal(isAllowedSender("VF-Cash", ""), true);
  assert.equal(isAllowedSender("Vodafone Cash", ""), true);
  assert.equal(isAllowedSender("InstaPay", ""), true);
  assert.equal(isAllowedSender("SpamSender", ""), false);
  assert.equal(isAllowedSender("MyBank", "MyBank,InstaPay"), true);
  assert.equal(isAllowedSender("VF-Cash", "MyBank,InstaPay"), false);
});

test("parsePaymentMessage extracts amount, provider, and txId from Arabic VF-Cash SMS", () => {
  const parsed = parsePaymentMessage(
    "VF-Cash",
    "تم استلام مبلغ ٣٢.٠٧ جنيه من رقم ٠١٠٠١٢٣٤٥٦٧ رقم العملية 987654321"
  );
  assert.equal(parsed.allowedSender, true);
  assert.equal(parsed.provider, "VF_CASH");
  assert.equal(parsed.amount, "32.07");
  assert.equal(parsed.externalTxId, "987654321");
});

test("parsePaymentMessage extracts amount, provider, and txId from English InstaPay SMS", () => {
  const parsed = parsePaymentMessage(
    "InstaPay",
    "You have received an InstaPay transfer of EGP 32.19 from Ahmed. Ref: IPN-445566"
  );
  assert.equal(parsed.allowedSender, true);
  assert.equal(parsed.provider, "INSTAPAY");
  assert.equal(parsed.amount, "32.19");
  assert.equal(parsed.externalTxId, "IPN-445566");
});

test("parsePaymentMessage prefers explicit externalTxId and handles unparsed messages", () => {
  const parsed = parsePaymentMessage(
    "Vodafone",
    "Thank you for using Vodafone Cash.",
    "CUSTOM-TX-001"
  );
  assert.equal(parsed.allowedSender, true);
  assert.equal(parsed.amount, null);
  assert.equal(parsed.externalTxId, "CUSTOM-TX-001");
});

test("extractAmount handles integer and comma-formatted amounts cleanly", () => {
  assert.equal(extractAmount("Received 32 EGP"), "32.00");
  assert.equal(extractAmount("تم اضافة 32.99 ج.م الى حسابك"), "32.99");
  assert.equal(extractAmount("No amount here"), null);
  assert.equal(extractExternalTxId("No ref here"), null);
});

test("formatPiastersToEgp formats 32.01-32.99 range accurately", () => {
  assert.equal(formatPiastersToEgp(3201), "32.01");
  assert.equal(formatPiastersToEgp(3299), "32.99");
});
