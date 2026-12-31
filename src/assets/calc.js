/* Perhitungan gaji pekerja di Korea (standar 2026). Dipakai di browser (window.Calc) dan Node (require). */
(function (root) {
  /* Tarif per tahun. Default = 2026; 2027 sudah ditetapkan (upah minimum, pensiun 5%, perawatan 13,90%). */
  var RATES_BY_YEAR = {
    2026: {
      year: 2026,
      minimumWage: 10320,          // upah minimum per jam 2026
      monthlyHours: 209,           // jam dasar per bulan (40 jam/minggu + 주휴)
      pension: 0.0475,             // 국민연금 bagian pekerja (total 9,5%)
      pensionMin: 410000,          // batas bawah dasar iuran (Jul 2026 - Jun 2027)
      pensionMax: 6590000,         // batas atas dasar iuran
      health: 0.03595,             // 건강보험 bagian pekerja
      longTermCare: 0.9448 / 7.19, // 장기요양 = iuran kesehatan × 13,14%
      employment: 0.009,           // 고용보험 bagian pekerja (bagian tunjangan pengangguran)
      jobSeekMax: 68100,           // batas atas tunjangan pengangguran per hari (2026)
      sicknessFlat: 49540,         // tunjangan sakit percontohan (상병수당) per hari, 60% upah minimum 8 jam (2026)
      sicknessMax: 68100           // batas atas tunjangan sakit model 60% upah rata-rata (2026)
    },
    2027: {
      year: 2027,
      minimumWage: 10700,          // upah minimum per jam 2027 (ditetapkan Agustus 2026)
      monthlyHours: 209,
      pension: 0.05,               // total 10% mulai 2027 (reformasi pensiun 2025)
      pensionMin: 410000,          // batas dasar iuran berubah Juli 2027; sementara memakai nilai Jul 2026
      pensionMax: 6590000,
      health: 0.03595,             // 7,19% tetap pada 2027
      longTermCare: 0.9994 / 7.19, // 13,90% dari iuran kesehatan (0,9994% dari penghasilan)
      employment: 0.01,            // 2,0% (pekerja 1,0%), disetujui kabinet 29 Des 2026, berlaku 1 Jan 2027
      jobSeekMax: 68100,           // rencana 103% batas bawah, tanggal berlaku belum jelas
      sicknessFlat: 51360,         // 60% × ₩10.700 × 8 jam
      sicknessMax: 68100
    }
  };
  var RATES = RATES_BY_YEAR[2027];

  /* Jalankan fn dengan tarif tahun tertentu, lalu kembalikan tarif default. */
  function withYear(year, fn) {
    var prev = RATES;
    RATES = RATES_BY_YEAR[year] || prev;
    try { return fn(); } finally { RATES = prev; }
  }

  function floor10(n) { return Math.floor(n / 10) * 10; }

  function earnedIncomeDeduction(gross) {
    var d;
    if (gross <= 5000000) d = gross * 0.7;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.min(d, 20000000);
  }

  var BRACKETS = [
    [14000000, 0.06, 0], [50000000, 0.15, 1260000], [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000], [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000], [1000000000, 0.42, 35940000], [Infinity, 0.45, 65940000]
  ];

  function progressiveTax(base) {
    if (base <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) return base * BRACKETS[i][1] - BRACKETS[i][2];
    }
  }

  function earnedIncomeTaxCredit(tax, gross) {
    var credit = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.3;
    var limit;
    if (gross <= 33000000) limit = 740000;
    else if (gross <= 70000000) limit = Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    else if (gross <= 120000000) limit = Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    else limit = Math.max(200000, 500000 - (gross - 120000000) * 0.5);
    return Math.min(credit, limit);
  }

  /* Potongan bulanan dari gaji kotor bulanan (lajang, tanpa tanggungan). */
  function deductions(monthlyGross, noEmploymentInsurance) {
    var m = Math.max(0, monthlyGross);
    var pensionBase = Math.min(Math.max(m, RATES.pensionMin), RATES.pensionMax);
    var pension = m > 0 ? floor10(pensionBase * RATES.pension) : 0;
    var health = floor10(m * RATES.health);
    var care = floor10(health * RATES.longTermCare);
    var employment = noEmploymentInsurance ? 0 : floor10(m * RATES.employment);
    var annual = m * 12;
    var taxBase = annual - earnedIncomeDeduction(annual) - 1500000 - (pension + health + care + employment) * 12;
    var computed = progressiveTax(Math.max(0, taxBase));
    var annualTax = Math.max(0, computed - earnedIncomeTaxCredit(computed, annual) - 130000);
    var incomeTax = floor10(annualTax / 12);
    var localTax = floor10(incomeTax * 0.1);
    return {
      pension: pension, health: health, longTermCare: care, employment: employment,
      incomeTax: incomeTax, localTax: localTax,
      total: pension + health + care + employment + incomeTax + localTax
    };
  }

  /* Gaji bulanan: gaji pokok + lembur (연장), malam (야간), hari libur (휴일).
     Tambahan 50% untuk lembur/malam/libur ≤8 jam, 100% untuk libur >8 jam (usaha ≥5 pekerja). */
  function monthlyPay(opts) {
    var hourly = Math.max(0, +opts.hourly || 0);
    var baseHours = Math.max(0, opts.baseHours == null ? RATES.monthlyHours : +opts.baseHours);
    var overtime = Math.max(0, +opts.overtimeHours || 0);
    var night = Math.max(0, +opts.nightHours || 0);
    var holiday = Math.max(0, +opts.holidayHours || 0);
    var holidayOver8 = Math.max(0, +opts.holidayOver8Hours || 0);
    var small = !!opts.smallWorkplace; // usaha <5 pekerja: tanpa tambahan 50%
    // Pertanian/peternakan/perikanan (근로기준법 63조): aturan jam kerja, lembur dan hari libur tidak berlaku,
    // tetapi tambahan kerja malam tetap dihitung (tafsiran Kementerian), kecuali kontrak memberi lebih.
    var agri = !!opts.agriculture;
    var noPremium = small || agri;

    var basePay = Math.round(hourly * baseHours);
    var premium = noPremium ? 1 : 1.5;
    var overtimePay = Math.round(hourly * overtime * premium);
    var nightPay = small ? 0 : Math.round(hourly * night * 0.5);
    var holidayPay = Math.round(hourly * (holiday * premium + holidayOver8 * (noPremium ? 1 : 2)));
    var gross = basePay + overtimePay + nightPay + holidayPay;

    var d = deductions(gross, opts.noEmploymentInsurance);
    var dorm = Math.max(0, +opts.dormDeduction || 0);
    var net = gross - d.total - dorm;
    var rate = Math.max(0, +opts.exchangeRate || 0);
    return {
      basePay: basePay, overtimePay: overtimePay, nightPay: nightPay, holidayPay: holidayPay,
      gross: gross, deductions: d, dormDeduction: dorm, net: net,
      netRupiah: rate ? Math.round(net * rate) : null,
      belowMinimum: hourly > 0 && hourly < RATES.minimumWage
    };
  }

  function parseDate(s) {
    var p = String(s).split('-').map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }

  /* Pesangon (퇴직금): upah rata-rata harian × 30 × (hari kerja / 365). lastDay = hari kerja terakhir. */
  function severance(opts) {
    var start = parseDate(opts.startDate);
    var retire = parseDate(opts.lastDay);
    retire.setUTCDate(retire.getUTCDate() + 1);
    var tenureDays = daysBetween(start, retire);
    var from = new Date(retire);
    from.setUTCMonth(from.getUTCMonth() - 3);
    var periodDays = daysBetween(from, retire);
    var wages3m = Math.max(0, +opts.wages3m || 0) + Math.max(0, +opts.annualBonus || 0) * 3 / 12;
    var avgDaily = periodDays > 0 ? wages3m / periodDays : 0;
    var eligible = tenureDays >= 365;
    var pay = eligible ? Math.round(avgDaily * 30 * tenureDays / 365) : 0;
    // Asuransi kepulangan (출국만기보험): majikan menyetor 8,3% upah bulanan; selisihnya dibayar majikan.
    var monthlyWage = Math.max(0, +opts.wages3m || 0) / 3;
    var insuranceEstimate = eligible ? Math.round(monthlyWage * 0.083 * tenureDays / 365 * 12) : 0;
    return {
      eligible: eligible,
      tenureDays: tenureDays,
      periodDays: periodDays,
      averageDailyWage: Math.round(avgDaily),
      severancePay: pay,
      insuranceEstimate: Math.min(insuranceEstimate, pay),
      employerDifference: Math.max(0, pay - insuranceEstimate)
    };
  }

  /* Pengembalian pensiun (반환일시금): iuran pekerja + majikan + bunga sederhana (perkiraan). */
  function pensionRefund(opts) {
    var wage = Math.max(0, +opts.monthlyWage || 0);
    var start = parseDate(opts.startMonth + '-01');
    var end = parseDate(opts.endMonth + '-01');
    var interest = opts.interestRate == null ? 0.03 : +opts.interestRate;
    var base = Math.min(Math.max(wage, RATES.pensionMin), RATES.pensionMax);
    var months = 0, contributions = 0, interestTotal = 0;
    for (var d = new Date(start); d <= end; d.setUTCMonth(d.getUTCMonth() + 1)) {
      var y = d.getUTCFullYear();
      var rate = y >= 2026 ? 0.09 + 0.005 * Math.min(y - 2025, 8) : 0.09; // naik 0,5%p per tahun sejak 2026
      var c = floor10(base * rate);
      var monthsToEnd = (end.getUTCFullYear() - y) * 12 + end.getUTCMonth() - d.getUTCMonth();
      contributions += c;
      interestTotal += c * interest * monthsToEnd / 12;
      months++;
    }
    return {
      months: months,
      contributions: contributions,
      interest: Math.round(interestTotal),
      total: Math.round(contributions + interestTotal)
    };
  }

  /* Uang libur mingguan (주휴수당): kerja ≥15 jam/minggu → (jam/40 × 8 jam) × upah per jam */
  function weeklyHolidayPay(opts) {
    var hourly = Math.max(0, +opts.hourly || 0);
    var hours = Math.max(0, +opts.weeklyHours || 0);
    var eligible = hours >= 15;
    var holidayHours = eligible ? Math.min(hours, 40) / 40 * 8 : 0;
    var weeklyPay = Math.round(holidayHours * hourly);
    return {
      eligible: eligible,
      holidayHours: Math.round(holidayHours * 100) / 100,
      weeklyHolidayPay: weeklyPay,
      monthlyHolidayPay: Math.round(weeklyPay * 365 / 7 / 12),
      belowMinimum: hourly > 0 && hourly < RATES.minimumWage
    };
  }

  /* Cuti tahunan (연차): <1 tahun 1 hari per bulan (maks 11), lalu 15 hari + 1 per 2 tahun (maks 25) */
  function annualLeave(opts) {
    var start = parseDate(opts.startDate);
    var on = parseDate(opts.baseDate);
    var months = (on.getUTCFullYear() - start.getUTCFullYear()) * 12 + on.getUTCMonth() - start.getUTCMonth();
    if (on.getUTCDate() < start.getUTCDate()) months--;
    months = Math.max(0, months);
    var years = Math.floor(months / 12);
    var days = years < 1 ? Math.min(months, 11) : Math.min(15 + Math.floor((years - 1) / 2), 25);
    var hourly = Math.max(0, +opts.hourly || 0);
    var unused = Math.max(0, +opts.unusedDays || 0);
    return {
      yearsWorked: years,
      monthsWorked: months,
      leaveDays: days,
      leavePay: Math.round(hourly * 8 * unused)
    };
  }

  var JOB_SEEK_DAYS = [ // [masa asuransi minimal (tahun), <50 tahun, ≥50 tahun/disabilitas]
    [10, 240, 270], [5, 210, 240], [3, 180, 210], [1, 150, 180], [0, 120, 120]
  ];

  /* Tunjangan pengangguran (구직급여): 60% upah rata-rata harian, batas atas ₩68.100, batas bawah 80% upah minimum */
  function unemployment(opts) {
    var wages3m = Math.max(0, +opts.wages3m || 0);
    var periodDays = Math.max(1, +opts.periodDays || 92);
    var dailyHours = Math.min(8, Math.max(1, +opts.dailyHours || 8));
    var insuredYears = Math.max(0, +opts.insuredYears || 0);
    var avgDaily = wages3m / periodDays;
    var min = RATES.minimumWage * 0.8 * dailyHours;
    var raw = avgDaily * 0.6;
    var capped = Math.min(raw, RATES.jobSeekMax);
    // Jika batas bawah lebih tinggi dari batas atas (2027: ₩68.480 > ₩68.100), batas bawah yang dibayar
    var daily = Math.round(Math.max(min, capped));
    var row = JOB_SEEK_DAYS.filter(function (r) { return insuredYears >= r[0]; })[0];
    var days = opts.over50 ? row[2] : row[1];
    return {
      averageDailyWage: Math.round(avgDaily),
      dailyBenefit: daily,
      cappedAt: min >= capped ? 'min' : raw > RATES.jobSeekMax ? 'max' : null,
      benefitDays: days,
      monthlyBenefit: daily * 30,
      totalBenefit: daily * days
    };
  }

  /* Batas potongan asrama/makan (숙식비 공제지침): % dari upah normal bulanan (통상임금) */
  var DORM_LIMITS = { house: { meals: 0.20, none: 0.15 }, temporary: { meals: 0.13, none: 0.08 } };

  function dormDeductionLimit(opts) {
    var wage = Math.max(0, +opts.ordinaryWage || 0);
    var rate = DORM_LIMITS[opts.housing === 'temporary' ? 'temporary' : 'house'][opts.meals ? 'meals' : 'none'];
    var limit = Math.floor(wage * rate);
    var actual = Math.max(0, +opts.actualDeduction || 0);
    return { rate: rate, limit: limit, excess: Math.max(0, actual - limit) };
  }

  /* Tabungan: (gaji bersih - biaya hidup - kiriman bulanan dipakai keluarga) × bulan + pesangon & pensiun perkiraan */
  function savings(opts) {
    var net = Math.max(0, +opts.monthlyNet || 0);
    var living = Math.max(0, +opts.monthlyLiving || 0);
    var months = Math.max(0, Math.floor(+opts.months || 0));
    var gross = Math.max(0, +opts.monthlyGross || 0);
    var monthly = Math.max(0, net - living);
    var saved = monthly * months;
    // Pesangon ≈ 1 bulan gaji per tahun (hanya jika ≥ 12 bulan); pensiun ≈ 9,5% gaji per bulan
    var severance = months >= 12 ? Math.round(gross * months / 12) : 0;
    var pension = Math.round(gross * 0.095 * months);
    var total = saved + severance + pension;
    var rate = Math.max(0, +opts.exchangeRate || 0);
    return {
      monthlySaving: monthly, saved: saved, severance: severance, pension: pension, total: total,
      totalRupiah: rate ? Math.round(total * rate) : null
    };
  }

  /* Kerja di hari libur nasional (관공서 공휴일): tempat kerja ≥5 pekerja wajib memberi libur berbayar.
     Jika tetap bekerja: upah libur (100%, kecuali pekerja bulanan yang sudah termasuk gaji) + upah kerja 150% (≤8 jam) / 200% (>8 jam). */
  function publicHolidayPay(opts) {
    var hourly = Math.max(0, +opts.hourly || 0);
    var hours = Math.max(0, +opts.hours || 0);
    var dailyHours = Math.max(0, opts.dailyHours == null ? 8 : +opts.dailyHours);
    var small = !!opts.smallWorkplace;
    var paidHoliday = small || opts.monthlySalaried ? 0 : Math.round(hourly * dailyHours);
    var workPay = small ? Math.round(hourly * hours)
      : Math.round(hourly * (Math.min(hours, 8) * 1.5 + Math.max(hours - 8, 0) * 2));
    return { paidHoliday: paidHoliday, workPay: workPay, total: paidHoliday + workPay };
  }

  function toMinutes(t) {
    var p = String(t).split(':').map(Number);
    return (p[0] || 0) * 60 + (p[1] || 0);
  }

  /* Menit kerja malam (22.00–06.00) di dalam satu shift; shift boleh melewati tengah malam. */
  function nightMinutes(startMin, endMin) {
    if (endMin <= startMin) endMin += 1440;
    var total = 0;
    // Jendela malam: 22.00–30.00 (06.00 hari berikutnya) dan 22.00 hari sebelumnya–06.00 hari ini.
    [[-120, 360], [1320, 1800], [2760, 3240]].forEach(function (w) {
      total += Math.max(0, Math.min(endMin, w[1]) - Math.max(startMin, w[0]));
    });
    return total;
  }

  /* Gaji shift (2/3 shift): lembur = jam di atas 8 per hari + di atas 40 per minggu; malam = 22.00–06.00. */
  function shiftPay(opts) {
    var hourly = Math.max(0, +opts.hourly || 0);
    var days = Math.max(0, Math.min(7, +opts.daysPerWeek || 0));
    var breakH = Math.max(0, +opts.breakHours || 0);
    var nightBreakH = Math.max(0, Math.min(breakH, +opts.nightBreakHours || 0));
    var s = toMinutes(opts.start), e = toMinutes(opts.end);
    var span = (e <= s ? e + 1440 : e) - s;
    var dailyWork = Math.max(0, span / 60 - breakH);
    var dailyNight = Math.max(0, nightMinutes(s, e) / 60 - nightBreakH);
    var weekly = dailyWork * days;
    var dailyOver = Math.max(0, dailyWork - 8) * days;
    var regular = Math.min(dailyWork, 8) * days;
    var weeklyOver = Math.max(0, regular - 40);
    var weeksPerMonth = 365 / 7 / 12;
    var overtimeMonth = (dailyOver + weeklyOver) * weeksPerMonth;
    var nightMonth = dailyNight * days * weeksPerMonth;
    var base = Math.round(hourly * RATES.monthlyHours);
    var overtimePay = Math.round(hourly * 1.5 * overtimeMonth);
    var nightPay = Math.round(hourly * 0.5 * nightMonth);
    return {
      dailyWork: Math.round(dailyWork * 100) / 100,
      dailyNight: Math.round(dailyNight * 100) / 100,
      weeklyHours: Math.round(weekly * 100) / 100,
      overtimeHoursMonth: Math.round(overtimeMonth * 10) / 10,
      nightHoursMonth: Math.round(nightMonth * 10) / 10,
      basePay: base, overtimePay: overtimePay, nightPay: nightPay,
      gross: base + overtimePay + nightPay,
      overLimit: dailyOver + weeklyOver > 12  // batas lembur 12 jam per minggu
    };
  }

  /* Batas jam kerja: 40 jam biasa + maksimal 12 jam lembur per minggu (tempat kerja ≥5 pekerja). */
  function weeklyLimit(opts) {
    var daily = Math.max(0, +opts.dailyHours || 0);
    var days = Math.max(0, Math.min(7, +opts.daysPerWeek || 0));
    var weekly = daily * days;
    var overtime = Math.max(0, daily - 8) * days + Math.max(0, Math.min(daily, 8) * days - 40);
    return {
      weekly: Math.round(weekly * 100) / 100,
      overtime: Math.round(overtime * 100) / 100,
      overBy: Math.round(Math.max(0, overtime - 12) * 100) / 100,
      noWeeklyRest: days >= 7
    };
  }

  function addDays(d, n) { var x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; }
  function isoDate(d) { return d.toISOString().slice(0, 10); }

  /* Cuti melahirkan (출산전후휴가): 90 hari (120 untuk kembar), minimal 45 hari (60 kembar) setelah melahirkan. */
  function maternityLeave(opts) {
    var start = parseDate(opts.startDate);
    var birth = parseDate(opts.birthDate);
    var total = opts.multiple ? 120 : 90;
    var minAfter = opts.multiple ? 60 : 45;
    var end = addDays(start, total - 1);
    var afterBirth = daysBetween(birth, end) + 1;
    var before = daysBetween(start, birth);
    return {
      totalDays: total, endDate: isoDate(end),
      daysBeforeBirth: before, daysAfterBirth: afterBirth,
      tooFewAfter: afterBirth < minAfter, minAfter: minAfter,
      paidByEmployerDays: opts.multiple ? 75 : 60
    };
  }

  /* Upah normal per jam (통상시급): gaji pokok + tunjangan tetap + bonus rutin tahunan/12, dibagi jam dasar.
     Sejak putusan Mahkamah Agung 19 Des 2024, bonus rutin dengan syarat masih bekerja tetap termasuk. */
  function ordinaryHourly(opts) {
    var hours = Math.max(1, +opts.monthlyHours || RATES.monthlyHours);
    var base = Math.max(0, +opts.basePay || 0);
    var allowances = Math.max(0, +opts.fixedAllowances || 0);
    var bonusMonthly = Math.max(0, +opts.annualBonus || 0) / 12;
    var otHours = Math.max(0, +opts.overtimeHours || 0);
    var withoutBonus = (base + allowances) / hours;
    var withBonus = (base + allowances + bonusMonthly) / hours;
    return {
      hourlyWithoutBonus: Math.round(withoutBonus),
      hourlyWithBonus: Math.round(withBonus),
      overtimeRateWithBonus: Math.round(withBonus * 1.5),
      monthlyOvertimeDifference: Math.round((withBonus - withoutBonus) * 1.5 * otHours)
    };
  }

  /* Tunjangan sakit percontohan (상병수당): masa tunggu 7 hari, maksimal 150 hari.
     'flat' = jumlah tetap per hari; 'wage' = 60% upah rata-rata harian dengan batas bawah/atas. */
  function sicknessBenefit(opts) {
    var daysOff = Math.max(0, Math.floor(+opts.daysOff || 0));
    var waiting = opts.waitingDays == null ? 7 : Math.max(0, +opts.waitingDays);
    var paidDays = Math.min(150, Math.max(0, daysOff - waiting));
    var daily = RATES.sicknessFlat;
    if (opts.scheme === 'wage') {
      daily = Math.round(Math.min(RATES.sicknessMax, Math.max(RATES.sicknessFlat, (+opts.avgDailyWage || 0) * 0.6)));
    }
    return { paidDays: paidDays, daily: daily, total: paidDays * daily };
  }

  /* Pajak tahunan (pajak penghasilan + pajak daerah 10%) untuk gaji bulanan tetap dan jumlah tanggungan. */
  function annualIncomeTax(monthlyGross, dependents) {
    var d = deductions(monthlyGross);
    var annual = Math.max(0, monthlyGross) * 12;
    var insurance = (d.pension + d.health + d.longTermCare + d.employment) * 12;
    var taxBase = annual - earnedIncomeDeduction(annual) - 1500000 * Math.max(1, dependents) - insurance;
    var computed = progressiveTax(Math.max(0, taxBase));
    var tax = Math.max(0, computed - earnedIncomeTaxCredit(computed, annual) - 130000);
    return Math.floor(tax * 1.1);
  }

  /* Berhenti di tengah tahun (중도퇴사 연말정산): pajak yang sudah dipotong selama N bulan dibandingkan
     dengan pajak sebenarnya atas penghasilan N bulan itu. Kredit pajak standar tetap dihitung penuh. */
  function midYearSettlement(opts) {
    var m = Math.max(0, +opts.monthlyGross || 0);
    var months = Math.min(12, Math.max(0, Math.floor(+opts.months || 0)));
    var deps = Math.max(1, Math.floor(+opts.dependents || 1));
    var d = deductions(m);
    var withheld = (d.incomeTax + d.localTax) * months;
    var income = m * months;
    var insurance = (d.pension + d.health + d.longTermCare + d.employment) * months;
    var taxBase = income - earnedIncomeDeduction(income) - 1500000 * deps - insurance;
    var computed = progressiveTax(Math.max(0, taxBase));
    var tax = Math.max(0, computed - earnedIncomeTaxCredit(computed, income) - 130000);
    var finalTax = Math.floor(tax * 1.1);
    return { withheld: withheld, finalTax: finalTax, refund: withheld - finalTax };
  }

  /* Penyesuaian pajak akhir tahun (연말정산): penghematan dari menambah tanggungan keluarga. */
  function yearEndDependents(opts) {
    var m = Math.max(0, +opts.monthlyGross || 0);
    var extra = Math.max(0, Math.floor(+opts.extraDependents || 0));
    var before = annualIncomeTax(m, 1);
    var after = annualIncomeTax(m, 1 + extra);
    return { taxBefore: before, taxAfter: after, saving: before - after };
  }

  /* Tambah bulan dengan aturan kalender: 31 Jan + 1 bulan = 28/29 Feb (bukan 3 Mar). */
  function addMonths(d, n) {
    var x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
    var last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
    x.setUTCDate(Math.min(d.getUTCDate(), last));
    return x;
  }

  /* Tanggal-tanggal penting pekerja EPS (E-9). Batas waktu dihitung konservatif:
     "dalam N hari sejak X" = X + N - 1 hari, supaya tidak terlambat karena beda cara menghitung. */
  function epsKeyDates(opts) {
    var out = [];
    function push(key, d, label, who) { out.push({ key: key, date: isoDate(d), label: label, who: who }); }
    if (opts.arrivalDate) {
      var a = parseDate(opts.arrivalDate);
      push('asuransi-pulang', addDays(a, 79), 'Batas bayar asuransi biaya pulang (귀국비용보험), 80 hari sejak tiba', 'pekerja');
      push('arc', addDays(a, 89), 'Batas registrasi kartu ARC (외국인등록), 90 hari sejak tiba', 'pekerja');
      var end3 = addDays(addMonths(a, 36), -1);
      push('perpanjangan-mulai', addDays(end3, -60), 'Majikan bisa mulai mengajukan perpanjangan (재고용), 60 hari sebelum 3 tahun habis', 'majikan');
      push('perpanjangan-akhir', addDays(end3, -7), 'Batas akhir majikan mengajukan perpanjangan, 7 hari sebelum 3 tahun habis', 'majikan');
      push('habis-3-tahun', end3, 'Masa kerja 3 tahun pertama berakhir', 'info');
      push('habis-4-10', addDays(addMonths(a, 58), -1), 'Masa kerja maksimal 4 tahun 10 bulan berakhir (jika diperpanjang)', 'info');
    }
    if (opts.contractStart) {
      var c = parseDate(opts.contractStart);
      push('asuransi-kecelakaan', addDays(c, 14), 'Batas daftar asuransi kecelakaan (상해보험), 15 hari sejak kontrak berlaku', 'pekerja');
      push('asuransi-majikan', addDays(c, 14), 'Batas majikan mendaftarkan asuransi kepulangan dan jaminan upah, 15 hari sejak kontrak berlaku', 'majikan');
      push('satu-tahun', addMonths(c, 12), 'Genap 1 tahun di majikan ini: berhak pesangon dan cuti tahunan 15 hari', 'info');
    }
    if (opts.jobEndDate) {
      var j = parseDate(opts.jobEndDate);
      push('daftar-cari-kerja', addDays(addMonths(j, 1), -1), 'Batas daftar cari kerja di Pusat Ketenagakerjaan (1 bulan sejak berhenti)', 'pekerja');
      push('pesangon-dibayar', addDays(j, 14), 'Batas majikan membayar gaji terakhir dan pesangon (14 hari sejak berhenti)', 'majikan');
    }
    if (opts.jobChangeAppliedDate) {
      // 외국인고용법 Pasal 25 ayat 3: izin kerja di tempat baru harus didapat dalam 3 bulan sejak mendaftar pindah kerja.
      var ap = parseDate(opts.jobChangeAppliedDate);
      push('izin-tempat-baru', addDays(addMonths(ap, 3), -1), 'Batas mendapat izin kerja di tempat baru (근무처 변경허가), 3 bulan sejak mendaftar pindah kerja', 'pekerja');
    }
    if (opts.departureDate) {
      var dep = parseDate(opts.departureDate);
      push('kembali-paling-cepat', addMonths(dep, 1), 'Paling cepat masuk kembali lewat program pekerja setia (1 bulan setelah keluar)', 'info');
      // 외국인고용법 Pasal 18-3: setelah keluar, tidak bisa bekerja lagi lewat EPS sebelum 6 bulan (kecuali pekerja setia).
      push('kembali-6-bulan', addMonths(dep, 6), 'Paling cepat bekerja lagi lewat jalur biasa (ujian khusus atau EPS-TOPIK), 6 bulan setelah keluar', 'info');
      push('klaim-pensiun', addDays(addMonths(dep, 60), -1), 'Batas klaim pengembalian pensiun (반환일시금), 5 tahun sejak keluar Korea', 'pekerja');
    }
    out.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    if (opts.today) {
      var t = parseDate(opts.today);
      out.forEach(function (e) { e.daysLeft = daysBetween(t, parseDate(e.date)); });
    }
    return out;
  }

  /* Satu hari kerja dari jam mulai-selesai: jam kerja bersih dan jam malam (22.00–06.00). */
  function workDay(opts) {
    if (!opts.start || !opts.end) return { work: 0, night: 0 };
    var s = toMinutes(opts.start), e = toMinutes(opts.end);
    var span = (e <= s ? e + 1440 : e) - s;
    var brk = Math.max(0, +opts.breakHours || 0);
    var nightBrk = Math.max(0, Math.min(brk, +opts.nightBreakHours || 0));
    var work = Math.max(0, span / 60 - brk);
    var night = Math.max(0, Math.min(work, nightMinutes(s, e) / 60 - nightBrk));
    return { work: Math.round(work * 100) / 100, night: Math.round(night * 100) / 100 };
  }

  function isoWeekKey(iso) {
    var d = parseDate(iso);
    var day = (d.getUTCDay() + 6) % 7;            // Senin = 0
    var monday = addDays(d, -day);
    return isoDate(monday);
  }

  /* Ringkasan catatan jam kerja untuk satu bulan ('YYYY-MM').
     entries: { 'YYYY-MM-DD': { s, e, b, nb, h, n } }  (h = kerja di hari libur, n = catatan)
     Lembur = jam di atas 8 per hari + jam biasa di atas 40 per minggu (Senin–Minggu, dihitung
     berurutan, jadi minggu yang melewati batas bulan tetap benar). Kerja hari libur dihitung
     terpisah dan tidak masuk hitungan 40 jam. Upah tambahan memakai aturan yang sama dengan
     monthlyPay (usaha <5 pekerja dan pertanian tanpa tambahan 50%). */
  function monthLog(entries, month, hourly, opts) {
    opts = opts || {};
    entries = entries || {};
    var r2 = function (x) { return Math.round(x * 100) / 100; };
    var dates = Object.keys(entries).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }).sort();
    var info = {}, byWeek = {};
    dates.forEach(function (d) {
      var en = entries[d];
      info[d] = workDay({ start: en.s, end: en.e, breakHours: en.b, nightBreakHours: en.nb });
      var k = isoWeekKey(d);
      (byWeek[k] = byWeek[k] || []).push(d);
    });
    var otOf = {}, weeks = [];
    Object.keys(byWeek).sort().forEach(function (k) {
      var cum = 0, total = 0;
      byWeek[k].forEach(function (d) {
        var w = info[d].work;
        total += w;
        if (entries[d].h) { otOf[d] = 0; return; }
        var reg = Math.min(w, 8);
        var weekly = Math.max(0, Math.min(reg, cum + reg - 40));
        cum += reg;
        otOf[d] = (w - reg) + weekly;
      });
      if (byWeek[k].some(function (d) { return d.slice(0, 7) === month; })) {
        weeks.push({ start: k, total: r2(total), over52: total > 52 });
      }
    });
    var days = [], sum = { days: 0, hours: 0, overtime: 0, night: 0, holiday8: 0, holidayOver8: 0 };
    dates.forEach(function (d) {
      if (d.slice(0, 7) !== month) return;
      var en = entries[d], w = info[d];
      days.push({ date: d, start: en.s, end: en.e, work: w.work, night: w.night, holiday: !!en.h,
        overtime: r2(otOf[d]), note: en.n || '' });
      sum.days += 1; sum.hours += w.work; sum.night += w.night; sum.overtime += otOf[d];
      if (en.h) { sum.holiday8 += Math.min(w.work, 8); sum.holidayOver8 += Math.max(0, w.work - 8); }
    });
    Object.keys(sum).forEach(function (k) { sum[k] = r2(sum[k]); });
    var p = monthlyPay({ hourly: hourly, baseHours: 0, overtimeHours: sum.overtime, nightHours: sum.night,
      holidayHours: sum.holiday8, holidayOver8Hours: sum.holidayOver8,
      smallWorkplace: opts.smallWorkplace, agriculture: opts.agriculture });
    var pay = { overtime: p.overtimePay, night: p.nightPay, holiday: p.holidayPay };
    pay.extra = pay.overtime + pay.night + pay.holiday;
    return { days: days, weeks: weeks, summary: sum, pay: pay };
  }

  /* Kiriman uang: biaya dipotong dari jumlah yang dikirim, sisanya dikonversi dengan kurs aplikasi.
     refRate (opsional) = kurs tengah pasar untuk menghitung biaya tersembunyi di kurs. */
  function remittance(opts) {
    var amount = Math.max(0, +opts.amount || 0);
    var fee = Math.max(0, +opts.fee || 0);
    var rate = Math.max(0, +opts.rate || 0);
    var converted = Math.max(0, amount - fee);
    var received = Math.round(converted * rate);
    var ref = Math.max(0, +opts.refRate || 0);
    var fair = Math.round(amount * ref);
    return {
      amount: amount, fee: fee, rate: rate, received: received,
      effectiveRate: amount ? received / amount : 0,
      lostRupiah: ref ? Math.max(0, fair - received) : null,
      costPercent: ref && amount ? Math.max(0, (fair - received) / fair * 100) : null
    };
  }
  /* Jumlah Won yang perlu dikirim agar penerima mendapat target Rupiah. */
  function remittanceNeeded(opts) {
    var rate = Math.max(0, +opts.rate || 0);
    if (!rate) return null;
    return Math.ceil(Math.max(0, +opts.target || 0) / rate) + Math.max(0, +opts.fee || 0);
  }

  /* Gaji tahunan di kontrak (mis. syarat E-7-4 ₩26 juta): gaji pokok + tunjangan tetap + bonus tetap. */
  function annualContractSalary(opts) {
    var hourly = Math.max(0, +opts.hourly || 0);
    var base = Math.max(0, opts.baseHours == null ? RATES.monthlyHours : +opts.baseHours);
    var allowance = Math.max(0, +opts.monthlyAllowance || 0);
    var bonus = Math.max(0, +opts.annualBonus || 0);
    var target = Math.max(0, opts.target == null ? 26000000 : +opts.target);
    var annual = Math.round(hourly * base * 12 + allowance * 12 + bonus);
    var neededHourly = base > 0 ? Math.max(0, Math.ceil((target - allowance * 12 - bonus) / (base * 12))) : null;
    return { annual: annual, meets: annual >= target, shortfall: Math.max(0, target - annual), neededHourly: neededHourly };
  }

  /* Berapa bulan menabung (gaji bersih − biaya hidup) untuk mencapai target dalam Rupiah. */
  function monthsToTarget(opts) {
    var monthly = Math.max(0, (+opts.monthlyNet || 0) - (+opts.monthlyLiving || 0));
    var rate = Math.max(0, +opts.exchangeRate || 0);
    var target = Math.max(0, +opts.targetRupiah || 0);
    if (!monthly || !rate) return null;
    return Math.ceil(target / (monthly * rate));
  }

  /* Pemeriksa slip gaji: bandingkan jumlah di slip dengan jumlah minimal menurut jam dan upah normal per jam
     (gaji pokok + tunjangan tetap) ÷ jam dasar. Selisih kecil karena pembulatan diabaikan. */
  function payslipCheck(opts) {
    var n = function (v) { return Math.max(0, +v || 0); };
    var baseHours = opts.baseHours == null ? RATES.monthlyHours : n(opts.baseHours);
    var basePay = n(opts.basePay), fixed = n(opts.fixedAllowance);
    var hourly = baseHours ? (basePay + fixed) / baseHours : 0;
    var exp = monthlyPay({ hourly: hourly, baseHours: 0, overtimeHours: opts.otHours, nightHours: opts.nightHours,
      holidayHours: opts.holHours, holidayOver8Hours: opts.holOver8Hours,
      smallWorkplace: opts.smallWorkplace, agriculture: opts.agriculture });
    var items = [];
    function add(key, label, expected, actual, hours) {
      expected = Math.round(expected); actual = Math.round(actual);
      var tol = Math.max(100, expected * 0.005);
      var short = expected - actual > tol ? expected - actual : 0;
      items.push({ key: key, label: label, expected: expected, actual: actual, shortfall: short, ok: !short, hours: hours });
    }
    add('base', 'Gaji pokok + tunjangan tetap (minimal upah minimum)', RATES.minimumWage * baseHours, basePay + fixed, baseHours);
    if (n(opts.otHours) || n(opts.otPay)) add('ot', 'Upah lembur (연장근로수당)', exp.overtimePay, n(opts.otPay), n(opts.otHours));
    if (n(opts.nightHours) || n(opts.nightPay)) add('night', 'Tambahan kerja malam (야간근로수당)', exp.nightPay, n(opts.nightPay), n(opts.nightHours));
    if (n(opts.holHours) || n(opts.holOver8Hours) || n(opts.holPay))
      add('hol', 'Upah kerja hari libur (휴일근로수당)', exp.holidayPay, n(opts.holPay), n(opts.holHours) + n(opts.holOver8Hours));
    var shortfall = items.reduce(function (a, it) { return a + it.shortfall; }, 0);
    var gross = basePay + fixed + n(opts.otPay) + n(opts.nightPay) + n(opts.holPay);
    var expectedDeductions = gross ? deductions(gross).total : 0;
    var actualDeductions = opts.deductionsTotal == null || opts.deductionsTotal === '' ? null : n(opts.deductionsTotal);
    return {
      hourly: Math.round(hourly), belowMinimum: hourly > 0 && hourly < RATES.minimumWage,
      items: items, shortfall: shortfall, gross: gross,
      expectedDeductions: expectedDeductions, actualDeductions: actualDeductions,
      deductionsHigh: actualDeductions !== null && actualDeductions > expectedDeductions * 1.25 + 10000
    };
  }

  /* Barang kiriman PMI ke Indonesia (PMK 141/2023): bebas bea masuk dan pajak impor sampai FOB USD 500 per kiriman,
     3 kali setahun untuk PMI terdaftar di KP2MI/BP2MI (1 kali jika tidak terdaftar). Kelebihannya dikenai bea masuk 7,5%
     ditambah pajak impor (tidak dihitung di sini). */
  function pmiShipment(opts) {
    var r2 = function (x) { return Math.round(x * 100) / 100; };
    var krw = Math.max(0, +opts.valueKrw || 0);
    var rate = Math.max(0, +opts.krwPerUsd || 0);
    var usd = rate ? krw / rate : 0;
    var maxPerYear = opts.registered ? 3 : 1;
    var used = Math.max(0, Math.floor(+opts.usedThisYear || 0));
    var excess = Math.max(0, usd - 500);
    return {
      usd: r2(usd), withinLimit: usd <= 500, excessUsd: r2(excess), dutyUsd: r2(excess * 0.075),
      maxPerYear: maxPerYear, remaining: Math.max(0, maxPerYear - used), quotaLeft: used < maxPerYear,
      limitKrw: Math.round(500 * rate)
    };
  }

  /* Tunjangan istirahat paksa (휴업수당, 근로기준법 Pasal 46): jika usaha dihentikan karena kesalahan majikan,
     minimal 70% upah rata-rata per hari; jika 70% itu melebihi upah normal per hari, cukup upah normal.
     Tidak berlaku wajib di tempat kerja dengan kurang dari 5 pekerja. */
  function shutdownAllowance(opts) {
    var avg = Math.max(0, +opts.avgDailyWage || 0);
    var ordinary = Math.max(0, +opts.ordinaryDailyWage || 0);
    var days = Math.max(0, +opts.days || 0);
    if (opts.smallWorkplace) return { perDay: 0, total: 0, required: false };
    var seventy = avg * 0.7;
    var perDay = Math.round(ordinary > 0 && seventy > ordinary ? ordinary : seventy);
    return { perDay: perDay, total: perDay * days, required: true };
  }

  /* Anggaran bulanan: gaji bersih dibagi menjadi biaya hidup, kiriman ke keluarga, dan sisa tabungan di Korea. */
  function budget(opts) {
    var income = Math.max(0, +opts.income || 0);
    var items = opts.items || {};
    var living = 0;
    Object.keys(items).forEach(function (k) { living += Math.max(0, +items[k] || 0); });
    var remit = Math.max(0, +opts.remit || 0);
    var free = income - living;
    var save = free - remit;
    var kept = Math.max(0, save);
    var months = Math.max(0, Math.floor(+opts.months || 0));
    var rate = Math.max(0, +opts.krwToIdr || 0);
    function pct(x) { return income ? Math.round(x / income * 1000) / 10 : 0; }
    return {
      living: living, perDay: Math.round(living / 30), free: free, remit: remit, save: save, deficit: save < 0,
      maxRemit: Math.max(0, free),
      livingPct: pct(living), remitPct: pct(remit), savePct: pct(kept),
      yearRemit: remit * 12, yearSave: kept * 12,
      totalRemit: remit * months, totalSave: kept * months,
      remitIdr: rate ? Math.round(remit * rate) : null,
      totalIdr: rate ? Math.round((remit + kept) * months * rate) : null
    };
  }

  /* Perkiraan waktu sholat dengan kriteria Kemenag RI: Subuh −20°, Isya −18°, Ashar mazhab Syafi'i,
     ihtiyat 2 menit, Imsak = Subuh − 10 menit. Posisi matahari memakai rumus PrayTimes.org.
     Hasil "HH:MM" dalam zona waktu tz (Korea = UTC+9). */
  var DEG = Math.PI / 180;
  function fixHour(h) { h = h % 24; return h < 0 ? h + 24 : h; }
  function julianDay(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    var A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  function sunPos(jd) {
    var D = jd - 2451545.0;
    var g = 357.529 + 0.98560028 * D;
    var q = (280.459 + 0.98564736 * D) % 360;
    var L = q + 1.915 * Math.sin(g * DEG) + 0.020 * Math.sin(2 * g * DEG);
    var e = 23.439 - 0.00000036 * D;
    var RA = Math.atan2(Math.cos(e * DEG) * Math.sin(L * DEG), Math.cos(L * DEG)) / DEG / 15;
    return { decl: Math.asin(Math.sin(e * DEG) * Math.sin(L * DEG)) / DEG, eqt: q / 15 - fixHour(RA) };
  }
  function prayerTimes(opts) {
    var parts = String(opts.date).split('-').map(Number);
    var lat = +opts.lat, lon = +opts.lon, tz = opts.tz == null ? 9 : +opts.tz;
    var ihtiyat = opts.ihtiyat == null ? 2 : +opts.ihtiyat;
    var jd = julianDay(parts[0], parts[1], parts[2]) - lon / (15 * 24);
    function noonAt(h) { return fixHour(12 - sunPos(jd + h / 24).eqt); }
    function angleTime(angle, h, before) {
      var p = sunPos(jd + h / 24);
      var cosH = (-Math.sin(angle * DEG) - Math.sin(p.decl * DEG) * Math.sin(lat * DEG)) / (Math.cos(p.decl * DEG) * Math.cos(lat * DEG));
      var t = Math.acos(Math.max(-1, Math.min(1, cosH))) / DEG / 15;
      var noon = fixHour(12 - p.eqt);
      return before ? noon - t : noon + t;
    }
    function asrAt(h) {
      var decl = sunPos(jd + h / 24).decl;
      return angleTime(-Math.atan(1 / (1 + Math.tan(Math.abs(lat - decl) * DEG))) / DEG, h, false);
    }
    var t = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, sunset: 18, isha: 18 };
    for (var i = 0; i < 2; i++) {
      t = { fajr: angleTime(20, t.fajr, true), sunrise: angleTime(0.833, t.sunrise, true), dhuhr: noonAt(t.dhuhr),
        asr: asrAt(t.asr), sunset: angleTime(0.833, t.sunset, false), isha: angleTime(18, t.isha, false) };
    }
    var raw = {};
    Object.keys(t).forEach(function (k) { raw[k] = t[k] + tz - lon / 15; });
    function mins(h, add) { return Math.round(h * 60 + add); }
    function hhmm(m) { m = ((m % 1440) + 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
    var m = { subuh: mins(raw.fajr, ihtiyat), terbit: mins(raw.sunrise, -ihtiyat), dzuhur: mins(raw.dhuhr, ihtiyat),
      ashar: mins(raw.asr, ihtiyat), maghrib: mins(raw.sunset, ihtiyat), isya: mins(raw.isha, ihtiyat) };
    m.imsak = m.subuh - 10;
    var out = { raw: raw, fastMinutes: m.maghrib - m.imsak };
    Object.keys(m).forEach(function (k) { out[k] = hhmm(m[k]); });
    return out;
  }

  /* Libur resmi Korea (관공서 공휴일) termasuk libur pengganti; sama dengan daftar di /libur-nasional/. */
  var KR_HOLIDAYS = ['2026-12-25', '2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01',
    '2027-05-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-06-06', '2027-07-17', '2027-07-19', '2027-08-15',
    '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-03', '2027-10-04', '2027-10-09', '2027-10-11',
    '2027-12-25', '2027-12-27'];

  /* Pulang sementara: hari kerja yang perlu cuti, dan batas kembali tanpa izin masuk kembali
     (1 tahun sejak keluar, atau tanggal habis izin tinggal jika lebih awal; dihitung konservatif). */
  function tripLeave(opts) {
    var d0 = parseDate(opts.depart), d1 = parseDate(opts.back);
    if (isNaN(d0) || isNaN(d1) || d1 < d0) return null;
    var hol = {};
    KR_HOLIDAYS.forEach(function (h) { hol[h] = true; });
    var lastWorkday = opts.saturdayWork ? 6 : 5;
    var days = daysBetween(d0, d1) + 1, leave = 0, holidays = 0;
    for (var i = 0; i < days; i++) {
      var d = addDays(d0, i), wd = d.getUTCDay();
      if (wd < 1 || wd > lastWorkday) continue;
      if (hol[isoDate(d)]) holidays++; else leave++;
    }
    var limit = addDays(addMonths(d0, 12), -1);
    var expiry = opts.stayExpiry ? parseDate(opts.stayExpiry) : null;
    var byStay = !!(expiry && !isNaN(expiry) && expiry < limit);
    if (byStay) limit = expiry;
    return { days: days, leaveDays: leave, holidayWorkdays: holidays, reentryBy: isoDate(limit), limitedByStay: byStay, backInTime: d1 <= limit };
  }

  /* Gaji terlambat: bunga 20% per tahun (근로기준법 37조) dan batas ganti rugi sampai 3 kali (sejak 23 Okt 2025). */
  function lateWage(opts) {
    var amount = Math.max(0, +opts.amount || 0), days = Math.max(0, Math.floor(+opts.days || 0));
    var interest = Math.round(amount * 0.2 * days / 365);
    return { interest: interest, total: amount + interest, punitiveMax: amount * 3 };
  }

  /* Belanja luar negeri (해외직구): batas bebas bea USD 150, atau USD 200 untuk barang daftar (목록통관) dari AS. */
  function directPurchase(opts) {
    var usd = Math.max(0, +opts.priceUsd || 0);
    var limit = opts.fromUS && opts.listClearance !== false ? 200 : 150;
    return { limit: limit, within: usd <= limit, vatEstimate: usd > limit ? Math.round(usd * 0.1 * 100) / 100 : 0 };
  }

  /* Masa berlaku kode bea cukai pribadi (개인통관고유부호) sejak 2026: terbit 2026 ke atas = 1 tahun sejak terbit
     (dihitung konservatif, sehari lebih awal); terbit sebelum 2026 = ulang tahun pemilik di 2027.
     Perpanjang dalam 30 hari sebelum/sesudah tanggal habis, atau kode dibatalkan otomatis. */
  function pccExpiry(opts) {
    var expiry;
    if (opts.issued && String(opts.issued) >= '2026-01-01') {
      var d = parseDate(opts.issued);
      if (isNaN(d)) return null;
      expiry = addDays(addMonths(d, 12), -1);
    } else {
      var md = String(opts.birthday || '').split('-').map(Number);
      if (md.length !== 2 || !md[0] || !md[1]) return null;
      var first = new Date(Date.UTC(2027, md[0] - 1, 1));
      var last = new Date(Date.UTC(2027, md[0], 0)).getUTCDate();
      expiry = new Date(Date.UTC(2027, md[0] - 1, Math.min(md[1], last)));
      if (isNaN(first)) return null;
    }
    return { expiry: isoDate(expiry), renewFrom: isoDate(addDays(expiry, -30)), renewUntil: isoDate(addDays(expiry, 30)) };
  }

  /* Dokumen kerja: surat keterangan kerja (사용증명서) bisa diminta sampai 3 tahun setelah berhenti
     (dihitung konservatif, sehari lebih awal); bukti penghasilan (소득금액증명) pekerja tersedia mulai 1 Mei tahun berikutnya. */
  function docDeadlines(opts) {
    var left = parseDate(opts.left);
    if (isNaN(left)) return null;
    return { certificateBy: isoDate(addDays(addMonths(left, 36), -1)), incomeProofFrom: (left.getUTCFullYear() + 1) + '-05-01' };
  }

  var api = { RATES: RATES, docDeadlines: docDeadlines, directPurchase: directPurchase, pccExpiry: pccExpiry, lateWage: lateWage, KR_HOLIDAYS: KR_HOLIDAYS, tripLeave: tripLeave, budget: budget, prayerTimes: prayerTimes, RATES_BY_YEAR: RATES_BY_YEAR, withYear: withYear, midYearSettlement: midYearSettlement, shutdownAllowance: shutdownAllowance, workDay: workDay, pmiShipment: pmiShipment, payslipCheck: payslipCheck, monthsToTarget: monthsToTarget, annualContractSalary: annualContractSalary, remittance: remittance, remittanceNeeded: remittanceNeeded, monthLog: monthLog, epsKeyDates: epsKeyDates, addMonths: addMonths, unemployment: unemployment, sicknessBenefit: sicknessBenefit, yearEndDependents: yearEndDependents, publicHolidayPay: publicHolidayPay, shiftPay: shiftPay, weeklyLimit: weeklyLimit, maternityLeave: maternityLeave, ordinaryHourly: ordinaryHourly, dormDeductionLimit: dormDeductionLimit, savings: savings, deductions: deductions, monthlyPay: monthlyPay,
    severance: severance, pensionRefund: pensionRefund,
    weeklyHolidayPay: weeklyHolidayPay, annualLeave: annualLeave };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(this);
