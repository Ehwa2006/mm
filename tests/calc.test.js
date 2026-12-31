const test = require('node:test');
const assert = require('node:assert');
const C = require('../src/assets/calc.js');

test('gaji pokok upah minimum 209 jam = ₩2.156.880', () => {
  assert.strictEqual(C.monthlyPay({ hourly: 10320 }).basePay, 2156880);
});

test('lembur 1,5x, malam +0,5x, libur ≤8 jam 1,5x, >8 jam 2x', () => {
  const r = C.monthlyPay({ hourly: 10000, overtimeHours: 10, nightHours: 10, holidayHours: 8, holidayOver8Hours: 2 });
  assert.strictEqual(r.overtimePay, 150000);
  assert.strictEqual(r.nightPay, 50000);
  assert.strictEqual(r.holidayPay, 120000 + 40000);
});

test('tempat kerja <5 pekerja: tanpa tambahan', () => {
  const r = C.monthlyPay({ hourly: 10000, overtimeHours: 10, nightHours: 10, holidayHours: 8, smallWorkplace: true });
  assert.strictEqual(r.overtimePay, 100000);
  assert.strictEqual(r.nightPay, 0);
  assert.strictEqual(r.holidayPay, 80000);
});

test('gaji bersih = kotor - potongan - asrama, konversi Rupiah', () => C.withYear(2026, () => {
  const r = C.monthlyPay({ hourly: 10320, overtimeHours: 40, dormDeduction: 200000, exchangeRate: 11.5 });
  assert.strictEqual(r.net, r.gross - r.deductions.total - 200000);
  assert.strictEqual(r.netRupiah, Math.round(r.net * 11.5));
  assert.strictEqual(r.deductions.pension, Math.floor(r.gross * 0.0475 / 10) * 10);
}));

test('upah di bawah minimum ditandai', () => C.withYear(2026, () => {
  assert.strictEqual(C.monthlyPay({ hourly: 9000 }).belowMinimum, true);
  assert.strictEqual(C.monthlyPay({ hourly: 10320 }).belowMinimum, false);
}));

test('pesangon 1 tahun, asuransi + selisih = pesangon', () => {
  const r = C.severance({ startDate: '2025-01-01', lastDay: '2025-12-31', wages3m: 9000000 });
  assert.strictEqual(r.tenureDays, 365);
  assert.strictEqual(r.severancePay, Math.round(9000000 / 92 * 30));
  assert.strictEqual(r.insuranceEstimate + r.employerDifference, r.severancePay);
});

test('pesangon kurang dari 1 tahun = 0', () => {
  const r = C.severance({ startDate: '2025-06-01', lastDay: '2026-05-30', wages3m: 9000000 });
  assert.strictEqual(r.eligible, false);
  assert.strictEqual(r.severancePay, 0);
});

test('pengembalian pensiun: 9% sebelum 2026, 9,5% di 2026', () => {
  const r = C.pensionRefund({ monthlyWage: 2000000, startMonth: '2025-11', endMonth: '2026-02', interestRate: 0 });
  assert.strictEqual(r.months, 4);
  assert.strictEqual(r.contributions, 180000 * 2 + 190000 * 2);
  assert.strictEqual(r.interest, 0);
});

test('pengembalian pensiun: bunga positif', () => {
  const r = C.pensionRefund({ monthlyWage: 2800000, startMonth: '2023-05', endMonth: '2026-04' });
  assert.strictEqual(r.months, 36);
  assert.ok(r.interest > 0 && r.total === r.contributions + r.interest);
});

test('uang libur mingguan: 40 jam upah minimum = 8 jam', () => {
  const r = C.weeklyHolidayPay({ hourly: 10320, weeklyHours: 40 });
  assert.strictEqual(r.weeklyHolidayPay, 82560);
  assert.strictEqual(C.weeklyHolidayPay({ hourly: 10000, weeklyHours: 20 }).weeklyHolidayPay, 40000);
  assert.strictEqual(C.weeklyHolidayPay({ hourly: 10000, weeklyHours: 14 }).eligible, false);
});

test('cuti tahunan: bulan pertama, 1 tahun 15 hari, 3 tahun 16 hari, maks 25', () => {
  assert.strictEqual(C.annualLeave({ startDate: '2026-01-01', baseDate: '2026-07-15' }).leaveDays, 6);
  assert.strictEqual(C.annualLeave({ startDate: '2025-01-01', baseDate: '2026-01-01' }).leaveDays, 15);
  assert.strictEqual(C.annualLeave({ startDate: '2023-01-01', baseDate: '2026-01-01' }).leaveDays, 16);
  assert.strictEqual(C.annualLeave({ startDate: '1990-01-01', baseDate: '2026-01-01' }).leaveDays, 25);
  assert.strictEqual(C.annualLeave({ startDate: '2024-01-01', baseDate: '2026-01-01', hourly: 12000, unusedDays: 5 }).leavePay, 480000);
});

test('tunjangan pengangguran: batas atas ₩68.100, batas bawah ₩66.048, hari', () => C.withYear(2026, () => {
  const hi = C.unemployment({ wages3m: 15000000, periodDays: 92, insuredYears: 5 });
  assert.strictEqual(hi.dailyBenefit, 68100);
  assert.strictEqual(hi.benefitDays, 210);
  const lo = C.unemployment({ wages3m: 3000000, periodDays: 92, insuredYears: 0.5 });
  assert.strictEqual(lo.dailyBenefit, 66048);
  assert.strictEqual(lo.benefitDays, 120);
  assert.strictEqual(C.unemployment({ wages3m: 9000000, insuredYears: 10, over50: true }).benefitDays, 270);
}));

test('gaji: tanpa asuransi pengangguran tidak ada potongan 고용보험', () => {
  assert.strictEqual(C.monthlyPay({ hourly: 10320, noEmploymentInsurance: true }).deductions.employment, 0);
  assert.ok(C.monthlyPay({ hourly: 10320 }).deductions.employment > 0);
});

test('batas potongan asrama: rumah 20%/15%, sementara 13%/8%, kelebihan', () => {
  const w = 2156880;
  assert.strictEqual(C.dormDeductionLimit({ ordinaryWage: w, housing: 'house', meals: true }).limit, Math.floor(w * 0.20));
  assert.strictEqual(C.dormDeductionLimit({ ordinaryWage: w, housing: 'house', meals: false }).limit, Math.floor(w * 0.15));
  assert.strictEqual(C.dormDeductionLimit({ ordinaryWage: w, housing: 'temporary', meals: true }).limit, Math.floor(w * 0.13));
  const r = C.dormDeductionLimit({ ordinaryWage: 2000000, housing: 'temporary', meals: false, actualDeduction: 250000 });
  assert.strictEqual(r.limit, 160000);
  assert.strictEqual(r.excess, 90000);
});

test('tabungan: sisa bulanan × bulan + pesangon + pensiun', () => {
  const r = C.savings({ monthlyNet: 2500000, monthlyLiving: 500000, months: 36, monthlyGross: 3000000, exchangeRate: 11.5 });
  assert.strictEqual(r.monthlySaving, 2000000);
  assert.strictEqual(r.saved, 72000000);
  assert.strictEqual(r.severance, 9000000);
  assert.strictEqual(r.pension, Math.round(3000000 * 0.095 * 36));
  assert.strictEqual(r.total, r.saved + r.severance + r.pension);
  assert.strictEqual(r.totalRupiah, Math.round(r.total * 11.5));
  assert.strictEqual(C.savings({ monthlyNet: 2500000, months: 11, monthlyGross: 3000000 }).severance, 0);
});

test('hari libur nasional: upah libur + 150%/200%, pekerja bulanan, <5 pekerja', () => {
  const r = C.publicHolidayPay({ hourly: 10000, hours: 10 });
  assert.strictEqual(r.paidHoliday, 80000);
  assert.strictEqual(r.workPay, 8 * 15000 + 2 * 20000);
  assert.strictEqual(r.total, 80000 + 160000);
  assert.strictEqual(C.publicHolidayPay({ hourly: 10000, hours: 8, monthlySalaried: true }).total, 120000);
  const s = C.publicHolidayPay({ hourly: 10000, hours: 8, smallWorkplace: true });
  assert.strictEqual(s.paidHoliday, 0);
  assert.strictEqual(s.workPay, 80000);
});

test('shift: jam malam melewati tengah malam dan jendela 22.00–06.00', () => {
  // Shift malam 20.00–08.00, istirahat 1 jam (di jam malam), 5 hari
  const r = C.shiftPay({ hourly: 10000, start: '20:00', end: '08:00', breakHours: 1, nightBreakHours: 1, daysPerWeek: 5 });
  assert.strictEqual(r.dailyWork, 11);
  assert.strictEqual(r.dailyNight, 7); // 22.00–06.00 = 8 jam, dikurangi istirahat 1 jam
  assert.strictEqual(r.weeklyHours, 55);
  const weeks = 365 / 7 / 12;
  assert.strictEqual(r.overtimeHoursMonth, Math.round(15 * weeks * 10) / 10);
  assert.strictEqual(r.basePay, 2090000);
  assert.strictEqual(r.overLimit, true);
});

test('shift: siang 08.00–17.00 tanpa malam, lembur mingguan dari hari ke-6', () => {
  const r = C.shiftPay({ hourly: 10000, start: '08:00', end: '17:00', breakHours: 1, daysPerWeek: 6 });
  assert.strictEqual(r.dailyWork, 8);
  assert.strictEqual(r.dailyNight, 0);
  assert.strictEqual(r.overtimeHoursMonth, Math.round(8 * 365 / 7 / 12 * 10) / 10);
  assert.strictEqual(r.overLimit, false);
});

test('batas jam kerja: 52 jam, lembur maks 12, hari libur mingguan', () => {
  assert.deepStrictEqual(C.weeklyLimit({ dailyHours: 8, daysPerWeek: 5 }), { weekly: 40, overtime: 0, overBy: 0, noWeeklyRest: false });
  const r = C.weeklyLimit({ dailyHours: 11, daysPerWeek: 5 });
  assert.strictEqual(r.weekly, 55);
  assert.strictEqual(r.overtime, 15);
  assert.strictEqual(r.overBy, 3);
  const s = C.weeklyLimit({ dailyHours: 8, daysPerWeek: 6 });
  assert.strictEqual(s.overtime, 8);
  assert.strictEqual(C.weeklyLimit({ dailyHours: 8, daysPerWeek: 7 }).noWeeklyRest, true);
});

test('cuti melahirkan: 90 hari, minimal 45 hari setelah melahirkan', () => {
  const r = C.maternityLeave({ startDate: '2026-11-01', birthDate: '2026-12-01' });
  assert.strictEqual(r.endDate, '2027-01-29');
  assert.strictEqual(r.daysBeforeBirth, 30);
  assert.strictEqual(r.daysAfterBirth, 60);
  assert.strictEqual(r.tooFewAfter, false);
  const late = C.maternityLeave({ startDate: '2026-11-01', birthDate: '2027-01-01' });
  assert.strictEqual(late.daysAfterBirth, 29);
  assert.strictEqual(late.tooFewAfter, true);
  assert.strictEqual(C.maternityLeave({ startDate: '2026-11-01', birthDate: '2026-12-01', multiple: true }).totalDays, 120);
});

test('upah normal per jam: bonus rutin menaikkan dasar lembur', () => {
  const r = C.ordinaryHourly({ basePay: 2156880, fixedAllowances: 0, annualBonus: 2508000, overtimeHours: 40 });
  assert.strictEqual(r.hourlyWithoutBonus, 10320);
  assert.strictEqual(r.hourlyWithBonus, Math.round((2156880 + 209000) / 209)); // 11.320
  assert.strictEqual(r.overtimeRateWithBonus, Math.round(11320 * 1.5));
  assert.strictEqual(r.monthlyOvertimeDifference, Math.round(1000 * 1.5 * 40));
});

test('tunjangan sakit: masa tunggu 7 hari, maks 150 hari, batas bawah/atas', () => C.withYear(2026, () => {
  assert.deepStrictEqual(C.sicknessBenefit({ daysOff: 20 }), { paidDays: 13, daily: 49540, total: 13 * 49540 });
  assert.strictEqual(C.sicknessBenefit({ daysOff: 5 }).total, 0);
  assert.strictEqual(C.sicknessBenefit({ daysOff: 400 }).paidDays, 150);
  assert.strictEqual(C.sicknessBenefit({ daysOff: 20, scheme: 'wage', avgDailyWage: 100000 }).daily, 60000);
  assert.strictEqual(C.sicknessBenefit({ daysOff: 20, scheme: 'wage', avgDailyWage: 200000 }).daily, 68100);
  assert.strictEqual(C.sicknessBenefit({ daysOff: 20, scheme: 'wage', avgDailyWage: 50000 }).daily, 49540);
}));

test('akhir tahun: tanggungan menurunkan pajak, tidak pernah negatif', () => {
  const r = C.yearEndDependents({ monthlyGross: 3500000, extraDependents: 2 });
  assert.ok(r.saving > 0);
  assert.strictEqual(r.taxBefore - r.taxAfter, r.saving);
  assert.ok(r.taxAfter >= 0);
  // pajak sebelum = pajak bulanan dari kalkulator gaji × 12 (selisih pembulatan kecil)
  const d = C.deductions(3500000);
  assert.ok(Math.abs(r.taxBefore - (d.incomeTax + d.localTax) * 12) < 200);
  // gaji rendah: penghematan tidak bisa lebih besar dari pajak yang dibayar
  const low = C.yearEndDependents({ monthlyGross: 1500000, extraDependents: 3 });
  assert.strictEqual(low.taxAfter, 0);
  assert.strictEqual(low.saving, low.taxBefore);
});

test('pertanian (pasal 63): lembur & hari libur tanpa tambahan, malam tetap +0,5', () => {
  const r = C.monthlyPay({ hourly: 10000, overtimeHours: 10, nightHours: 10, holidayHours: 8, holidayOver8Hours: 2, agriculture: true });
  assert.strictEqual(r.overtimePay, 100000);
  assert.strictEqual(r.nightPay, 50000);
  assert.strictEqual(r.holidayPay, 100000);
});

test('addMonths: akhir bulan tidak meloncat ke bulan berikutnya', () => {
  const d = (s) => new Date(s + 'T00:00:00Z');
  assert.strictEqual(C.addMonths(d('2027-01-31'), 1).toISOString().slice(0, 10), '2027-02-28');
  assert.strictEqual(C.addMonths(d('2028-01-31'), 1).toISOString().slice(0, 10), '2028-02-29');
  assert.strictEqual(C.addMonths(d('2024-03-05'), 36).toISOString().slice(0, 10), '2027-03-05');
});

test('tanggal penting EPS: dari tanggal tiba dan kontrak', () => {
  const list = C.epsKeyDates({ arrivalDate: '2024-03-05', contractStart: '2024-03-08', today: '2024-03-10' });
  const by = Object.fromEntries(list.map(e => [e.key, e]));
  assert.strictEqual(by['arc'].date, '2024-06-02');             // 5 Mar + 89 hari
  assert.strictEqual(by['asuransi-pulang'].date, '2024-05-23');  // 5 Mar + 79 hari
  assert.strictEqual(by['asuransi-kecelakaan'].date, '2024-03-22');
  assert.strictEqual(by['habis-3-tahun'].date, '2027-03-04');
  assert.strictEqual(by['perpanjangan-mulai'].date, '2027-01-03');
  assert.strictEqual(by['perpanjangan-akhir'].date, '2027-02-25');
  assert.strictEqual(by['habis-4-10'].date, '2029-01-04');
  assert.strictEqual(by['satu-tahun'].date, '2025-03-08');
  assert.strictEqual(by['arc'].daysLeft, 84);
  // urut berdasarkan tanggal
  const dates = list.map(e => e.date);
  assert.deepStrictEqual(dates, [...dates].sort());
});

test('tanggal penting EPS: berhenti kerja dan keluar Korea', () => {
  const list = C.epsKeyDates({ jobEndDate: '2027-03-01', departureDate: '2029-01-10' });
  const by = Object.fromEntries(list.map(e => [e.key, e]));
  assert.strictEqual(by['daftar-cari-kerja'].date, '2027-03-31');
  assert.strictEqual(by['pesangon-dibayar'].date, '2027-03-15');
  assert.strictEqual(by['kembali-paling-cepat'].date, '2029-02-10');
  assert.strictEqual(by['klaim-pensiun'].date, '2034-01-09');
  assert.strictEqual(list[0].daysLeft, undefined);
});

test('workDay: jam kerja bersih dan jam malam, termasuk lewat tengah malam', () => {
  assert.deepStrictEqual(C.workDay({ start: '08:00', end: '17:00', breakHours: 1 }), { work: 8, night: 0 });
  assert.deepStrictEqual(C.workDay({ start: '20:00', end: '08:00', breakHours: 1, nightBreakHours: 1 }), { work: 11, night: 7 });
  assert.deepStrictEqual(C.workDay({ start: '21:30', end: '23:00', breakHours: 0 }), { work: 1.5, night: 1 });
  assert.deepStrictEqual(C.workDay({ start: '', end: '17:00' }), { work: 0, night: 0 });
});

test('monthLog: lembur harian + mingguan, hari libur, upah tambahan', () => {
  // Minggu 7–13 Des 2026 (Senin–Minggu): 6 hari × 9 jam kerja, lalu Minggu kerja di hari libur 10 jam
  const entries = {};
  ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']
    .forEach(d => { entries[d] = { s: '08:00', e: '18:00', b: 1 }; });
  entries['2026-12-13'] = { s: '09:00', e: '19:00', b: 0, h: true };
  const r = C.monthLog(entries, '2026-12', 10000);
  assert.strictEqual(r.summary.days, 7);
  assert.strictEqual(r.summary.hours, 64);
  // 1 jam/hari × 6 (harian) + Sabtu 8 jam biasa melewati 40 jam (mingguan) = 14
  assert.strictEqual(r.summary.overtime, 14);
  assert.strictEqual(r.days.find(d => d.date === '2026-12-12').overtime, 9);
  assert.strictEqual(r.summary.holiday8, 8);
  assert.strictEqual(r.summary.holidayOver8, 2);
  assert.strictEqual(r.pay.overtime, 14 * 10000 * 1.5);
  assert.strictEqual(r.pay.holiday, 10000 * (8 * 1.5 + 2 * 2));
  assert.strictEqual(r.pay.extra, r.pay.overtime + r.pay.night + r.pay.holiday);
  assert.deepStrictEqual(r.weeks, [{ start: '2026-12-07', total: 64, over52: true }]);
});

test('monthLog: minggu yang melewati batas bulan dan usaha kecil', () => {
  // Senin 28 Des 2026 – Minggu 3 Jan 2027: 4 hari di Desember + 2 hari di Januari, masing-masing 8 jam
  const entries = {};
  ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']
    .forEach(d => { entries[d] = { s: '08:00', e: '17:00', b: 1 }; });
  const dec = C.monthLog(entries, '2026-12', 10000);
  const jan = C.monthLog(entries, '2027-01', 10000);
  assert.strictEqual(dec.summary.overtime, 0);           // baru 32 jam di Desember
  assert.strictEqual(jan.summary.overtime, 8);           // Sabtu 2 Jan: jam ke-41 sampai 48
  assert.strictEqual(jan.days[1].overtime, 8);
  const small = C.monthLog(entries, '2027-01', 10000, { smallWorkplace: true });
  assert.strictEqual(small.pay.overtime, 8 * 10000);     // tanpa tambahan 50%
  // Shift malam lewat tengah malam tercatat di tanggal mulai
  const night = C.monthLog({ '2026-12-01': { s: '22:00', e: '07:00', b: 1, nb: 1 } }, '2026-12', 10000);
  assert.strictEqual(night.summary.night, 7);
  assert.strictEqual(night.pay.night, 7 * 10000 * 0.5);
});

test('remittance: biaya dipotong, kurs, biaya tersembunyi dibanding kurs tengah', () => {
  const r = C.remittance({ amount: 1000000, fee: 5000, rate: 11.9, refRate: 12.1 });
  assert.strictEqual(r.received, Math.round(995000 * 11.9));       // 11.840.500
  assert.strictEqual(r.lostRupiah, 12100000 - 11840500);           // 259.500
  assert.ok(Math.abs(r.costPercent - 259500 / 12100000 * 100) < 1e-9);
  assert.strictEqual(C.remittance({ amount: 3000, fee: 5000, rate: 12 }).received, 0);
  assert.strictEqual(C.remittance({ amount: 100000, rate: 12 }).costPercent, null);
  // kebalikan: Rp10.000.000 dengan kurs 11,9 dan biaya 5.000
  const need = C.remittanceNeeded({ target: 10000000, rate: 11.9, fee: 5000 });
  assert.strictEqual(need, Math.ceil(10000000 / 11.9) + 5000);
  assert.ok(C.remittance({ amount: need, fee: 5000, rate: 11.9 }).received >= 10000000);
  assert.strictEqual(C.remittanceNeeded({ target: 1, rate: 0 }), null);
});

test('annualContractSalary: syarat gaji tahunan E-7-4', () => {
  const r26 = C.annualContractSalary({ hourly: 10320 });
  assert.strictEqual(r26.annual, 10320 * 209 * 12);                 // 25.882.560
  assert.strictEqual(r26.meets, false);
  assert.strictEqual(r26.shortfall, 26000000 - 25882560);
  assert.strictEqual(r26.neededHourly, Math.ceil(26000000 / (209 * 12)));   // 10.367
  const r27 = C.annualContractSalary({ hourly: 10700 });
  assert.strictEqual(r27.annual, 26835600);
  assert.strictEqual(r27.meets, true);
  const withAllowance = C.annualContractSalary({ hourly: 10320, monthlyAllowance: 20000 });
  assert.strictEqual(withAllowance.meets, true);                    // 25.882.560 + 240.000
});

test('monthsToTarget: bulan untuk mencapai target Rupiah', () => {
  // (2.450.000 − 400.000) × 11,5 = Rp23.575.000 per bulan → Rp300 juta butuh 13 bulan
  assert.strictEqual(C.monthsToTarget({ monthlyNet: 2450000, monthlyLiving: 400000, exchangeRate: 11.5, targetRupiah: 300000000 }), 13);
  assert.strictEqual(C.monthsToTarget({ monthlyNet: 400000, monthlyLiving: 400000, exchangeRate: 11.5, targetRupiah: 1 }), null);
  assert.strictEqual(C.monthsToTarget({ monthlyNet: 2450000, monthlyLiving: 0, exchangeRate: 0, targetRupiah: 1 }), null);
});

test('payslipCheck: lembur dibayar tanpa tambahan 50% terdeteksi', () => C.withYear(2026, () => {
  const r = C.payslipCheck({ basePay: 2156880, baseHours: 209, otHours: 40, otPay: 412800 });
  assert.strictEqual(r.hourly, 10320);
  const ot = r.items.find(i => i.key === 'ot');
  assert.strictEqual(ot.expected, 619200);
  assert.strictEqual(ot.shortfall, 206400);
  assert.strictEqual(r.items.find(i => i.key === 'base').ok, true);
  assert.strictEqual(r.shortfall, 206400);
  // Tunjangan tetap menaikkan upah normal per jam dan upah lembur
  const r2 = C.payslipCheck({ basePay: 2156880, fixedAllowance: 209000, baseHours: 209, otHours: 10, otPay: 154800 });
  assert.strictEqual(r2.hourly, 11320);
  assert.strictEqual(r2.items.find(i => i.key === 'ot').expected, 169800);
  assert.strictEqual(r2.shortfall, 15000);
}));

test('payslipCheck: upah minimum, pembulatan kecil, usaha kecil, potongan', () => C.withYear(2026, () => {
  const low = C.payslipCheck({ basePay: 2100000, baseHours: 209 });
  assert.strictEqual(low.belowMinimum, true);
  assert.strictEqual(low.items[0].shortfall, 2156880 - 2100000);
  const round = C.payslipCheck({ basePay: 2156880, otHours: 40, otPay: 619150 });   // selisih ₩50: diabaikan
  assert.strictEqual(round.shortfall, 0);
  const small = C.payslipCheck({ basePay: 2156880, otHours: 40, otPay: 412800, nightHours: 10, nightPay: 0, smallWorkplace: true });
  assert.strictEqual(small.shortfall, 0);
  const ded = C.payslipCheck({ basePay: 2156880, deductionsTotal: 600000 });
  assert.strictEqual(ded.expectedDeductions, C.deductions(2156880).total);
  assert.strictEqual(ded.deductionsHigh, true);
  assert.strictEqual(C.payslipCheck({ basePay: 2156880 }).actualDeductions, null);
}));

test('tanggal penting EPS: batas 3 bulan izin kerja di tempat baru', () => {
  const r = C.epsKeyDates({ jobChangeAppliedDate: '2027-03-10' });
  const it = r.find(x => x.key === 'izin-tempat-baru');
  assert.strictEqual(it.date, '2027-06-09');
  assert.strictEqual(it.who, 'pekerja');
  // Akhir bulan: 30 Nov + 3 bulan = 28 Feb (bukan 2 Maret), dikurangi 1 hari
  assert.strictEqual(C.epsKeyDates({ jobChangeAppliedDate: '2026-11-30' }).find(x => x.key === 'izin-tempat-baru').date, '2027-02-27');
});

test('tanggal penting EPS: aturan 6 bulan sebelum bekerja lagi', () => {
  const r = C.epsKeyDates({ departureDate: '2029-01-10' });
  assert.strictEqual(r.find(x => x.key === 'kembali-paling-cepat').date, '2029-02-10');
  assert.strictEqual(r.find(x => x.key === 'kembali-6-bulan').date, '2029-07-10');
  // 31 Agustus + 6 bulan = 28/29 Februari
  assert.strictEqual(C.epsKeyDates({ departureDate: '2027-08-31' }).find(x => x.key === 'kembali-6-bulan').date, '2028-02-29');
});

test('pmiShipment: batas bebas bea USD 500 dan kuota per tahun', () => {
  const ok = C.pmiShipment({ valueKrw: 700000, krwPerUsd: 1450, registered: true, usedThisYear: 1 });
  assert.strictEqual(ok.usd, 482.76);
  assert.strictEqual(ok.withinLimit, true);
  assert.strictEqual(ok.remaining, 2);
  assert.strictEqual(ok.limitKrw, 725000);
  const over = C.pmiShipment({ valueKrw: 1015000, krwPerUsd: 1450, registered: true });
  assert.strictEqual(over.usd, 700);
  assert.strictEqual(over.excessUsd, 200);
  assert.strictEqual(over.dutyUsd, 15);
  const unreg = C.pmiShipment({ valueKrw: 100000, krwPerUsd: 1450, registered: false, usedThisYear: 1 });
  assert.strictEqual(unreg.maxPerYear, 1);
  assert.strictEqual(unreg.quotaLeft, false);
  assert.strictEqual(C.pmiShipment({ valueKrw: 100000, krwPerUsd: 0 }).usd, 0);
});

test('midYearSettlement: berhenti di tengah tahun biasanya dapat pengembalian', () => {
  const r = C.midYearSettlement({ monthlyGross: 2800000, months: 6 });
  const d = C.deductions(2800000);
  assert.strictEqual(r.withheld, (d.incomeTax + d.localTax) * 6);
  assert.ok(r.finalTax < r.withheld);
  assert.strictEqual(r.refund, r.withheld - r.finalTax);
  // Setahun penuh: pajak akhir sama dengan perhitungan tahunan biasa
  const full = C.midYearSettlement({ monthlyGross: 2800000, months: 12 });
  assert.strictEqual(full.finalTax, C.yearEndDependents({ monthlyGross: 2800000, extraDependents: 0 }).taxBefore);
  // Tanggungan tambahan menurunkan pajak akhir
  assert.ok(C.midYearSettlement({ monthlyGross: 2800000, months: 6, dependents: 2 }).finalTax <= r.finalTax);
});

test('shutdownAllowance: 70% upah rata-rata, dibatasi upah normal, usaha kecil', () => {
  const r = C.shutdownAllowance({ avgDailyWage: 100000, ordinaryDailyWage: 82560, days: 5 });
  assert.strictEqual(r.perDay, 70000);
  assert.strictEqual(r.total, 350000);
  // 70% × 130.000 = 91.000 > upah normal 82.560 → boleh dibayar upah normal
  assert.strictEqual(C.shutdownAllowance({ avgDailyWage: 130000, ordinaryDailyWage: 82560, days: 1 }).perDay, 82560);
  assert.strictEqual(C.shutdownAllowance({ avgDailyWage: 100000, days: 3, smallWorkplace: true }).required, false);
});

test('withYear: tarif 2027 (upah minimum 10.700, pensiun 5%, perawatan 13,90%)', () => {
  const r27 = C.withYear(2027, () => C.monthlyPay({ hourly: 10700, baseHours: 209 }));
  assert.strictEqual(r27.gross, 2236300);
  assert.strictEqual(r27.deductions.pension, 111810);
  assert.strictEqual(r27.deductions.health, 80390);
  assert.strictEqual(r27.deductions.longTermCare, 11170);
  assert.strictEqual(r27.deductions.employment, 22360);
  assert.strictEqual(r27.belowMinimum, false);
  // Tarif default sejak 1 Januari 2027 adalah 2027; withYear(2026) tetap tersedia
  assert.strictEqual(C.withYear(2026, () => C.monthlyPay({ hourly: 10320, baseHours: 209 }).deductions.pension), 102450);
  assert.strictEqual(C.withYear(2027, () => C.monthlyPay({ hourly: 10320 }).belowMinimum), true);
  // Tahun yang tidak dikenal memakai tarif default
  assert.strictEqual(C.withYear(1999, () => C.monthlyPay({ hourly: 10700, baseHours: 209 }).deductions.pension), 111810);
});

test('budget: biaya hidup, kiriman, dan sisa tabungan', () => {
  const items = { makan: 200000, pulsa: 30000, transport: 40000, pribadi: 70000, hiburan: 100000, lain: 50000, sewa: 0 };
  const r = C.budget({ income: 2300000, items, remit: 1300000, months: 58, krwToIdr: 11.9 });
  assert.strictEqual(r.living, 490000);
  assert.strictEqual(r.perDay, 16333);
  assert.strictEqual(r.free, 1810000);
  assert.strictEqual(r.save, 510000);
  assert.strictEqual(r.deficit, false);
  assert.strictEqual(r.livingPct, 21.3);
  assert.strictEqual(r.remitPct, 56.5);
  assert.strictEqual(r.savePct, 22.2);
  assert.strictEqual(r.yearRemit, 15600000);
  assert.strictEqual(r.totalRemit, 75400000);
  assert.strictEqual(r.totalSave, 29580000);
  assert.strictEqual(r.remitIdr, 15470000);
  assert.strictEqual(r.totalIdr, Math.round(1810000 * 58 * 11.9));
  // Defisit: kiriman lebih besar dari sisa gaji
  const d = C.budget({ income: 1000000, items: { a: 800000 }, remit: 500000, months: 12 });
  assert.strictEqual(d.save, -300000);
  assert.strictEqual(d.deficit, true);
  assert.strictEqual(d.savePct, 0);
  assert.strictEqual(d.totalSave, 0);
  assert.strictEqual(d.maxRemit, 200000);
  assert.strictEqual(d.remitIdr, null);
  // Tanpa gaji: persentase 0, bukan NaN; nilai negatif diabaikan
  const z = C.budget({ income: 0, items: { a: -5, b: 'x' }, remit: 0 });
  assert.strictEqual(z.livingPct, 0);
  assert.strictEqual(z.living, 0);
});

test('prayerTimes: posisi matahari cocok dengan pustaka astral (±60 detik), kriteria Kemenag', () => {
  const sec = (s) => { const [h, m, x] = s.split(':').map(Number); return h * 3600 + m * 60 + x; };
  // Nilai acuan dari astral (Python): Subuh −20°, terbit/terbenam 0,833°, Isya −18°, Ashar bayangan 1×
  const refs = [
    ['2027-02-08', 37.5665, 126.9780, { fajr: '05:50:57', sunrise: '07:30:06', dhuhr: '12:46:13', asr: '15:40:20', sunset: '18:02:49', isha: '19:31:55' }],
    ['2027-03-09', 37.5665, 126.9780, { fajr: '05:16:02', sunrise: '06:53:18', dhuhr: '12:42:46', asr: '16:00:53', sunset: '18:32:44', isha: '19:59:58' }],
    ['2026-06-21', 37.5665, 126.9780, { fajr: '02:59:39', sunrise: '05:11:14', dhuhr: '12:33:48', asr: '16:27:20', sunset: '19:56:26', isha: '21:51:20' }],
    ['2026-12-21', 35.1796, 129.0756, { fajr: '05:46:44', sunrise: '07:28:15', dhuhr: '12:21:31', asr: '14:57:33', sunset: '17:14:56', isha: '18:46:16' }],
  ];
  for (const [date, lat, lon, ref] of refs) {
    const r = C.prayerTimes({ date, lat, lon });
    for (const k of Object.keys(ref)) {
      assert.ok(Math.abs(r.raw[k] * 3600 - sec(ref[k])) < 60, `${date} ${k}: ${r.raw[k]}`);
    }
  }
  // Seoul, 1 Ramadan 1448 H (8 Feb 2027): ihtiyat 2 menit, imsak 10 menit sebelum Subuh
  const s = C.prayerTimes({ date: '2027-02-08', lat: 37.5665, lon: 126.9780 });
  assert.strictEqual(s.subuh, '05:53');
  assert.strictEqual(s.imsak, '05:43');
  assert.strictEqual(s.terbit, '07:28');
  assert.strictEqual(s.maghrib, '18:05');
  assert.strictEqual(s.fastMinutes, 742);
  // Tanpa ihtiyat, Maghrib = matahari terbenam dibulatkan ke menit terdekat
  assert.strictEqual(C.prayerTimes({ date: '2027-02-08', lat: 37.5665, lon: 126.9780, ihtiyat: 0 }).maghrib, '18:03');
});

test('tripLeave: hari cuti, libur Korea, dan batas kembali tanpa izin masuk kembali', () => {
  const r = C.tripLeave({ depart: '2027-03-05', back: '2027-03-21' });
  assert.strictEqual(r.days, 17);
  assert.strictEqual(r.leaveDays, 11);
  assert.strictEqual(r.holidayWorkdays, 0);
  assert.strictEqual(r.reentryBy, '2028-03-04');
  assert.strictEqual(r.limitedByStay, false);
  assert.strictEqual(r.backInTime, true);
  // Kerja hari Sabtu: tambah 3 hari Sabtu
  assert.strictEqual(C.tripLeave({ depart: '2027-03-05', back: '2027-03-21', saturdayWork: true }).leaveDays, 14);
  // Chuseok 14–16 Sep 2027 tidak perlu cuti
  const c = C.tripLeave({ depart: '2027-09-13', back: '2027-09-19' });
  assert.strictEqual(c.leaveDays, 2);
  assert.strictEqual(c.holidayWorkdays, 3);
  // Izin tinggal habis lebih dulu: batas kembali = tanggal habis izin tinggal
  const e = C.tripLeave({ depart: '2027-03-05', back: '2027-10-10', stayExpiry: '2027-09-30' });
  assert.strictEqual(e.reentryBy, '2027-09-30');
  assert.strictEqual(e.limitedByStay, true);
  assert.strictEqual(e.backInTime, false);
  // Tanggal kembali sebelum berangkat
  assert.strictEqual(C.tripLeave({ depart: '2027-03-10', back: '2027-03-01' }), null);
  assert.strictEqual(C.tripLeave({ depart: '', back: '2027-03-01' }), null);
});

test('lateWage: bunga 20% per tahun dan batas ganti rugi 3 kali', () => {
  const r = C.lateWage({ amount: 2000000, days: 60 });
  assert.strictEqual(r.interest, 65753);
  assert.strictEqual(r.total, 2065753);
  assert.strictEqual(r.punitiveMax, 6000000);
  assert.strictEqual(C.lateWage({ amount: -1, days: 10 }).interest, 0);
});

test('unemployment 2027: batas bawah ₩68.480 lebih tinggi dari batas atas, batas bawah yang dibayar', () => {
  const r = C.withYear(2027, () => C.unemployment({ wages3m: 12000000, periodDays: 92, insuredYears: 4 }));
  assert.strictEqual(r.dailyBenefit, 68480);
  assert.strictEqual(r.cappedAt, 'min');
  // 2026: upah tinggi tetap dibatasi ₩68.100
  const r26 = C.withYear(2026, () => C.unemployment({ wages3m: 12000000, periodDays: 92, insuredYears: 4 }));
  assert.strictEqual(r26.dailyBenefit, 68100);
  assert.strictEqual(r26.cappedAt, 'max');
  // 2026: upah rendah naik ke batas bawah ₩66.048
  assert.strictEqual(C.withYear(2026, () => C.unemployment({ wages3m: 8400000, periodDays: 92, insuredYears: 2 })).cappedAt, 'min');
});

test('directPurchase: batas bebas bea USD 150, AS USD 200 untuk barang daftar', () => {
  assert.deepStrictEqual(C.directPurchase({ priceUsd: 149.99 }), { limit: 150, within: true, vatEstimate: 0 });
  assert.strictEqual(C.directPurchase({ priceUsd: 180, fromUS: true }).within, true);
  assert.strictEqual(C.directPurchase({ priceUsd: 180, fromUS: true, listClearance: false }).within, false);
  assert.strictEqual(C.directPurchase({ priceUsd: 250, fromUS: true }).vatEstimate, 25);
});

test('pccExpiry: 1 tahun untuk kode terbit 2026, ulang tahun 2027 untuk kode lama', () => {
  assert.deepStrictEqual(C.pccExpiry({ issued: '2026-03-10' }), { expiry: '2027-03-09', renewFrom: '2027-02-07', renewUntil: '2027-04-08' });
  assert.strictEqual(C.pccExpiry({ issued: '2024-05-01', birthday: '08-17' }).expiry, '2027-08-17');
  assert.strictEqual(C.pccExpiry({ birthday: '02-29' }).expiry, '2027-02-28');
  assert.strictEqual(C.pccExpiry({ birthday: '' }), null);
});

test('docDeadlines: batas minta surat keterangan kerja dan tanggal bukti penghasilan', () => {
  assert.deepStrictEqual(C.docDeadlines({ left: '2027-03-15' }), { certificateBy: '2030-03-14', incomeProofFrom: '2028-05-01' });
  assert.strictEqual(C.docDeadlines({ left: '' }), null);
});
