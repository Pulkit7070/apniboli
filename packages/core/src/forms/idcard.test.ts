import { describe, expect, it } from "vitest";
import { parseIdCard } from "./index";

const now = new Date("2026-11-30T10:00:00+05:30");

describe("parseIdCard", () => {
  it("reads name, date of birth, age and gender from card text", () => {
    const text = "भारत सरकार\nGovernment of India\nरमेश कुमार\nRAMESH KUMAR\nजन्म तिथि/DOB: 15/08/1984\nपुरुष/ MALE\n1234 5678 9012\nमेरा आधार, मेरी पहचान";
    expect(parseIdCard(text, now)).toEqual({ name: "Ramesh Kumar", dob: "1984-08-15", age: 42, gender: "Male", sawIdNumber: true });
  });
  it("handles a female card and a birthday later in the year", () => {
    const r = parseIdCard("Government of India\nSunita Devi\nDOB: 20/12/1990\nFEMALE", now);
    expect(r).toMatchObject({ name: "Sunita Devi", age: 35, gender: "Female", sawIdNumber: false });
  });
  it("returns nulls for text that is not a card", () => {
    expect(parseIdCard("hello world", now)).toEqual({ name: null, dob: null, age: null, gender: null, sawIdNumber: false });
  });
  it("ignores impossible or future dates", () => {
    expect(parseIdCard("Ramesh Kumar\nDOB: 31/02/1984", now).dob).toBeNull();
    expect(parseIdCard("Ramesh Kumar\nDOB: 01/01/2030", now).dob).toBeNull();
  });
});
