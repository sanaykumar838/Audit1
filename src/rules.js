(() => {
  const KN = window.__KN__ = window.__KN__ || {};
  const D = KN.data;
  const U = KN.utils;

  const safeMod = (tag, fn) => {
    try { fn(); } catch (e) { KN.err && KN.err('rules:' + tag, e); }
  };

  const evaluate = (rec, refDate) => {
    const findings = [], notes = [], batchNotes = [];
    if (rec.dup_msg) notes.push(`পোর্টাল সতর্কতা: ${rec.dup_msg}`);
    const nm = U.nm;
    const add = (code, sev, src, cat, prob, act, who = null, ptsOverride = null) => {
      findings.push({
        code, sev, src, cat, prob, act,
        who: who || (src === D.SRC_DC ? D.WHO_SUP : D.WHO_FIELD),
        pts: ptsOverride !== null ? ptsOverride : (D.PTS[sev] || 0)
      });
    };

    const holder = rec.members.find(m => m.rel === 'self') || null;
    const spouseMem = rec.members.find(m => m.rel === 'spouse') || null;
    const isUrban = D.URBAN_SET.has(rec.location) || /পৌরসভা|সিটি/.test(rec.union || '');
    const hMar = (holder && holder.marital) || rec.marital;
    const holderAge = (holder && holder.age !== null) ? holder.age : rec.age;
    const hGen = (holder && holder.gender) || rec.gender;
    const subDt = U.parseDateTime(rec.app_dt_raw);
    const refYear = refDate.getFullYear();
    let incomeAnalysis = null;

    // Module 0: C-1 to C-6
    safeMod('M0', () => {
      for (const x of rec.members) {
        if (x.govt_employee === true && !['govt_job', 'retired', null].includes(x.livelihood)) {
          add('C-1', 'MINOR', D.SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)}-কে 'সরকারি চাকরিজীবী: হ্যাঁ' দেখানো হয়েছে, কিন্তু পেশায় সরকারি চাকরি লেখা নেই।`, 'সদস্যের প্রকৃত পেশা জেনে দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
        } else if (x.livelihood === 'govt_job' && x.govt_employee === false) {
          add('C-1', 'MINOR', D.SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)}-এর পেশা 'সরকারি চাকরি', কিন্তু 'সরকারি চাকরিজীবী' প্রশ্নে 'না' দেওয়া।`, 'সদস্যের প্রকৃত পেশা জেনে দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
        }
        if (D.SALARIED_OCC.has(x.livelihood) && x.income_present && x.income === 0) {
          add('C-2', 'MINOR', D.SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)}-এর পেশা চাকরি/গার্মেন্টস, কিন্তু বার্ষিক আয় শূন্য লেখা।`, 'সদস্যের বার্ষিক আয় জেনে আয়ের ঘরটি পূরণ করুন, অথবা পেশা সংশোধন করুন।');
        }
        if (x.income > 0 && x.age !== null && x.age < 10) {
          add('C-3', 'MINOR', D.SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)} (${U.toBn(x.age)} বছর)-এর নামে বার্ষিক আয় ${U.tkBn(x.income)} টাকা লেখা।`, 'আয়টি কোন সদস্যের তা জেনে সঠিক সদস্যের সারিতে বসান।');
        } else if (x.livelihood === 'unemployed' && x.income > 0) {
          add('C-3', 'MINOR', D.SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)}-কে বেকার দেখানো হয়েছে, অথচ বার্ষিক আয় ${U.tkBn(x.income)} টাকা।`, 'সদস্যের আয়ের উৎস জেনে পেশা বা আয় সংশোধন করুন।');
        }
        if (x.age !== null && x.age < 15 && D.WORK_OCC.has(x.livelihood)) {
          add('C-4', 'MINOR', D.SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)} (${U.toBn(x.age)} বছর)-এর পেশা কর্মজীবী হিসেবে দেখানো হয়েছে।`, 'জন্মতারিখ ও পেশা যাচাই করে যেটি ভুল সেটি সংশোধন করুন।');
        }
        if (D.LOW_PAY_OCC.has(x.livelihood) && x.income >= 360000) {
          add('C-5', 'MINOR', D.SRC_HH, 'পেশা, আয় ও সম্পদ', `${nm(x)}-এর পেশা দিনমজুর/রিকশাচালক/গৃহকর্মী, কিন্তু বার্ষিক আয় ${U.tkBn(x.income)} টাকা (মাসে প্রায় ${U.tkBn(x.income / 12)})।`, 'সদস্যের প্রকৃত পেশা ও আয় জেনে যেটি ভুল সেটি সংশোধন করুন।');
        }
        if (x.livelihood === 'day_labor' && x.age !== null && x.age >= 18 && x.income > 0 && x.income < 30000) {
          add('C-6', 'MAJOR', D.SRC_HH, 'পেশা, আয় ও সম্পদ', `${nm(x)} (${U.toBn(x.age)} বছর, দিনমজুর)-এর বার্ষিক আয় মাত্র ${U.tkBn(x.income)} টাকা — দিনে প্রায় ${U.tkBn(x.income / 300)} টাকা, যা প্রচলিত হারের তুলনায় অস্বাভাবিক কম।`, 'সদস্যের কাছে মাসে কত দিন কাজ ও দিনের মজুরি জেনে বার্ষিক আয় হিসাব করে সংশোধন করুন।');
        }
      }
    });

    // Module 1: L-1.1 to L-1.9
    safeMod('M1', () => {
      if (rec.wall === 'brick' && rec.roof === 'brick' && (rec.toilet === 'unimproved' || rec.toilet === 'none')) {
        const sev = ((rec.tenure === 'rent' || rec.tenure === 'sublet') && isUrban) ? 'MINOR' : 'MAJOR';
        add('L-1.1', sev, D.SRC_HH, 'ঘর, বিদ্যুৎ ও রান্না', 'ঘর পাকা (ইট/সিমেন্টের দেয়াল ও ছাদ), কিন্তু টয়লেট অনুন্নত বা নেই দেখানো হয়েছে।', 'টয়লেটের ধরন সরেজমিনে দেখে সঠিক উত্তরটি সংশোধন করুন।');
      }
      if (rec.electricity === 'none') {
        const heavy = ['fridge', 'heater'].filter(x => rec.assets.has(x)).map(x => D.ASSET_BN[x]).concat(rec.fuel === 'electric' ? ['রান্নায় বিদ্যুৎ'] : []);
        const light = ['fan', 'tv'].filter(x => rec.assets.has(x)).map(x => D.ASSET_BN[x]);
        if (heavy.length) add('L-1.2', 'CRITICAL', D.SRC_HH, 'ঘর, বিদ্যুৎ ও রান্না', `বিদ্যুৎ সংযোগ নেই বলা হয়েছে, অথচ ${heavy.join(', ')} আছে।`, 'বিদ্যুৎ সংযোগ ও যন্ত্রগুলো সরেজমিনে দেখুন; যে উত্তরটি ভুল সেটি সংশোধন করুন।');
        else if (light.length && !rec.assets.has('solar')) add('L-1.2', 'MAJOR', D.SRC_HH, 'ঘর, বিদ্যুৎ ও রান্না', `বিদ্যুৎ বা সোলার কোনোটিই নেই, অথচ ${light.join(', ')} আছে।`, 'বিদ্যুৎ বা সোলার সংযোগ আছে কি না দেখে বিদ্যুতের উৎস বা পরিসম্পদ সংশোধন করুন।');
      }
      if (rec.electricity === 'solar' && (rec.assets.has('fridge') || rec.assets.has('heater') || rec.fuel === 'electric')) {
        add('L-1.3', 'MAJOR', D.SRC_HH, 'ঘর, বিদ্যুৎ ও রান্না', 'বিদ্যুতের উৎস সোলার, অথচ ফ্রিজ/হিটার বা বিদ্যুতে রান্না দেখানো হয়েছে।', 'বিদ্যুতের উৎস (জাতীয় গ্রিড না সোলার) সরেজমিনে নিশ্চিত করে সংশোধন করুন।');
      }
      if (rec.roof === 'brick' && (rec.wall === 'straw' || rec.wall === 'mud')) {
        add('L-1.4', 'MAJOR', D.SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', 'ছাদ ইট/সিমেন্টের, অথচ দেয়াল খড় বা মাটির — বাস্তবে এমন ঘর হয় না।', 'ঘর দেখে দেয়াল ও ছাদের সঠিক উপকরণ বসিয়ে সংশোধন করুন।');
      }
      if (rec.fuel === 'supply_gas' && rec.upazila && D.NO_GAS.has(U.clean(rec.upazila))) {
        add('L-1.7', 'MAJOR', D.SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', `ঠিকানার এলাকায় (${rec.upazila}) পাইপলাইন গ্যাস নেই, অথচ রান্নার জ্বালানি 'সাপ্লাই গ্যাস' দেখানো হয়েছে।`, 'জ্বালানি সম্ভবত এলপিজি সিলিন্ডার — নিশ্চিত হয়ে সংশোধন করুন।');
      }
      if (rec.dining === true && rec.rooms === 1) {
        add('L-1.8', 'MINOR', D.SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', 'মোট কক্ষ ১টি, অথচ পৃথক খাবার ঘর আছে বলা হয়েছে।', "কক্ষ সংখ্যা ও 'পৃথক খাবার ঘর' — দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।");
      }
      const nMem = rec.members.length || rec.hh_size || 0;
      if (rec.rooms !== null && nMem > 0) {
        if (rec.rooms === 0) add('L-1.9', 'MINOR', D.SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', `খানার মোট কক্ষ সংখ্যা ০ লেখা, অথচ সদস্য ${U.toBn(nMem)} জন।`, 'খানায় গিয়ে কক্ষ সংখ্যা জেনে সংশোধন করুন।');
        else {
          const ppr = nMem / rec.rooms;
          if (ppr >= 7 || (ppr >= 5 && nMem >= 9)) {
            add('L-1.9', 'MINOR', D.SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', `খানার সদস্য ${U.toBn(nMem)} জন, কিন্তু মোট কক্ষ মাত্র ${U.toBn(rec.rooms)}টি — প্রতি কক্ষে গড়ে ${U.toBn(ppr.toFixed(1))} জন।`, 'খানায় গিয়ে কক্ষ সংখ্যা ও সদস্য-তালিকা মিলিয়ে দেখুন; যেটি ভুল সেটি সংশোধন করুন।');
          }
        }
      }
    });

    // L-1.10 Asset Poverty Paradox
    safeMod('L1.10', () => {
      if (!rec.assets_blank) {
        const durables = D.CONSUMER_DURABLES.filter(x => rec.assets.has(x));
        const isKutcha = (rec.wall === 'straw' || rec.wall === 'mud') && (rec.floor === 'mud' || rec.floor === 'bamboo') && (rec.roof === 'straw' || rec.roof === 'tin');
        if (isKutcha && durables.length >= 6) {
          const house = `দেয়াল ${D.WALL_BN[rec.wall] || rec.wall}, মেঝে ${D.FLOOR_BN[rec.floor] || rec.floor}, ছাদ ${D.ROOF_BN[rec.roof] || rec.roof}`;
          add('L-1.10', 'MAJOR', D.SRC_HH, 'পেশা, আয় ও সম্পদ', `ঘর সম্পূর্ণ কাঁচা (${house}), অথচ ${U.toBn(durables.length)}টি ভোগ্য সম্পদ আছে বলা হয়েছে: ${durables.map(x => D.ASSET_BN[x]).join(', ')}।`, 'সরেজমিনে আবার গিয়ে ঘর ও প্রতিটি সম্পদ মিলিয়ে দেখুন; যে উত্তর ভুল সেটি সংশোধন করুন।');
        }
      }
    });

    // Income vs Assets + Module 2: L-2.1, L-2.5
    safeMod('M2', () => {
      const costly = D.H_ASSETS.filter(x => rec.assets.has(x));
      if (costly.length) {
        const totInc = rec.members.reduce((s, m) => s + Math.max(0, m.income || 0), 0);
        const earners = rec.members.filter(m => (m.income || 0) > 0);
        const abroadMoney = (rec.remittance === true) || (rec.abroad > 0);
        const need = costly.reduce((s, x) => s + (D.ASSET_PRICE[x] || 0), 0);
        const names = costly.map(x => D.ASSET_BN[x]).join(', ');
        let decision, risk, reason;
        if (totInc >= need) {
          decision = 'সামঞ্জস্যপূর্ণ'; risk = 'নিম্ন';
          reason = `${U.toBn(earners.length)} জন সদস্যের মোট বার্ষিক আয় ${U.tkBn(totInc)} টাকা — ${names} কেনা ও রাখার জন্য (আনুমানিক ${U.tkBn(need)} টাকা) যথেষ্ট${abroadMoney ? '; এ ছাড়া বিদেশ থেকেও অর্থ আসে' : ''}।`;
        } else if (totInc > 0 || abroadMoney) {
          decision = 'সামঞ্জস্যপূর্ণ'; risk = 'মধ্যম';
          const parts = [totInc > 0 ? `${U.toBn(earners.length)} জন সদস্যের মোট বার্ষিক আয় ${U.tkBn(totInc)} টাকা` : 'কোনো সদস্যের আয় লেখা নেই'];
          if (abroadMoney) parts.push('বিদেশ থেকে অর্থ আসে (পরিমাণ ফরমে নেই)');
          reason = `${parts.join('; ')} — আয়ের উৎস আছে, তাই অসামঞ্জস্য নয়; তবে ${names}-এর আনুমানিক দাম ${U.tkBn(need)} টাকা, যা লেখা আয়ের চেয়ে বেশি।`;
        } else {
          decision = 'অসামঞ্জস্যপূর্ণ'; risk = 'উচ্চ';
          reason = `পরিবারের কোনো সদস্যের আয় লেখা নেই এবং বিদেশ বা অন্য কোনো উৎস থেকে অর্থ আসে না, অথচ ${names} আছে (আনুমানিক দাম ${U.tkBn(need)} টাকা)।`;
        }
        incomeAnalysis = { household_income: totInc, remittance: abroadMoney, assets: costly.map(x => D.ASSET_BN[x]), asset_value: need, decision, risk, reason };
        if (rec.members.length > 0 && decision === 'অসামঞ্জস্যপূর্ণ') {
          const skipMoto = costly.length === 1 && costly[0] === 'motorcycle' && rec.members.some(m => m.livelihood === 'transport');
          if (!skipMoto) {
            add('L-2.1', costly.length >= 3 ? 'CRITICAL' : 'MAJOR', D.SRC_HH, 'পেশা, আয় ও সম্পদ', `পরিবারের কোনো সদস্যের আয় নেই এবং বিদেশ বা অন্য কোনো উৎস থেকে অর্থ আসে না, অথচ ${names} আছে।`, 'সদস্যদের পেশা ও আয় জেনে নিন এবং সম্পদগুলো সরেজমিনে দেখুন; ভুল উত্তর সংশোধন করুন।');
          }
        }
      }
      if (rec.laborer === 'none') {
        const dl = rec.members.filter(m => m.livelihood === 'day_labor');
        if (dl.length) add('L-2.5', 'MINOR', D.SRC_DC, 'পেশা, আয় ও সম্পদ', `পিএমটি অংশে 'শ্রমিক/দিনমজুর নেই', অথচ সদস্য-তালিকায় ${dl.map(nm).join(', ')} দিনমজুর।`, 'দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
      }
    });

    // Module 3: L-3.1, L-3.2, L-3.4, L-3.6, D-13, L-3.7
    safeMod('M3', () => {
      if (['widowed', 'divorced', 'separated'].includes(hMar) && ((spouseMem && (spouseMem.marital === 'married' || !spouseMem.marital)) || rec.nominee_rel === 'spouse')) {
        add('L-3.1', 'CRITICAL', D.SRC_HH, 'সদস্য ও পরিবারের তথ্য', `আবেদনকারী ${nm(holder) || rec.name_bn || ''}-কে বিধবা/তালাকপ্রাপ্ত দেখানো হয়েছে, অথচ স্বামী ${spouseMem ? nm(spouseMem) + ' ' : ''}সদস্য-তালিকায় বা নমিনি হিসেবে আছেন।`, 'বর্তমান বৈবাহিক অবস্থা যাচাই করে বৈবাহিক অবস্থা অথবা সদস্য/নমিনির তথ্য সংশোধন করুন।');
      }
      const mother = (holder && holder.gender === 'F') ? holder : ((spouseMem && spouseMem.gender === 'F') ? spouseMem : (rec.gender === 'F' ? { name_bn: rec.name_bn, age: rec.age, line: 1 } : null));
      const mcPairs = [];
      if (mother && mother.age !== null) {
        for (const c of rec.members) { if (c.rel === 'child' && c.age !== null && (mother.age - c.age) < 12) mcPairs.push([mother, c]); }
      }
      if (holderAge !== null) {
        const hObj = holder || { name_bn: rec.name_bn, age: holderAge, line: 1 };
        for (const p of rec.members) { if (p.rel === 'parent' && p.gender === 'F' && p.age !== null && (p.age - holderAge) < 12) mcPairs.push([p, hObj]); }
      }
      if (mcPairs.length) {
        const txt = mcPairs.map(([m_, c]) => `${nm(m_)} (${U.toBn(m_.age)} বছর) ও ${nm(c)} (${U.toBn(c.age)} বছর) — ব্যবধান ${U.toBn(m_.age - c.age)} বছর`).join('; ');
        add('L-3.2', 'MAJOR', D.SRC_DC, 'বয়স ও জন্মতারিখ', `মা ও সন্তানের বয়সের ব্যবধান ১২ বছরের কম: ${txt}।`, 'জন্ম নিবন্ধন/NID দেখে মা ও সন্তানের জন্মতারিখ বা সম্পর্ক যাচাই করে সংশোধন করুন।');
      }
      for (const x of rec.members) {
        if (x.health === 'incapable' && ['day_labor', 'garment', 'rickshaw', 'transport'].includes(x.livelihood)) {
          add('L-3.4', 'MAJOR', D.SRC_HH, 'সদস্য ও পরিবারের তথ্য', `${nm(x)}-কে সম্পূর্ণ অক্ষম দেখানো হয়েছে, অথচ পেশা কায়িক শ্রম।`, 'স্বাস্থ্য অবস্থা বা পেশার যেটি ভুল সেটি সংশোধন করুন।');
          break;
        }
      }
      const nList = rec.members.length;
      const declaredCounts = [rec.hh_size, rec.family_size_hdr].filter(c => c !== null && c > 0);
      if (nList > 0 && declaredCounts.some(c => c !== nList)) {
        const wrongC = declaredCounts.find(c => c !== nList);
        add('L-3.6', 'MAJOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `পিএমটি অংশে খানার সদস্য সংখ্যা ${U.toBn(wrongC)} জন লেখা, কিন্তু সদস্য-তালিকায় আছেন ${U.toBn(nList)} জন।`, 'সদস্য-তালিকা আবেদনকারীর সাথে মিলিয়ে খানার সদস্য সংখ্যা বা তালিকা সংশোধন করুন।');
      }
      if (rec.children !== null && nList > 0) {
        const allAges = rec.members.every(m => m.age !== null);
        const u18 = rec.members.filter(m => m.age !== null && m.age < 18).length;
        if (allAges && rec.children !== u18) {
          add('L-3.6', 'MINOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `পিএমটি অংশে শিশু ${U.toBn(rec.children)} জন লেখা, কিন্তু সদস্য-তালিকায় ১৮ বছরের কম ${U.toBn(u18)} জন।`, 'শিশু সংখ্যা সদস্য-তালিকা অনুযায়ী সংশোধন করুন।');
        } else if (!allAges && u18 > rec.children) {
          add('L-3.6', 'MINOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `পিএমটি অংশে শিশু ${U.toBn(rec.children)} জন লেখা, কিন্তু সদস্য-তালিকায় ১৮ বছরের কম অন্তত ${U.toBn(u18)} জন।`, 'শিশু সংখ্যা সদস্য-তালিকা অনুযায়ী সংশোধন করুন।');
        }
      }
      const youngMar = rec.members.filter(x => x.age !== null && x.age < 18 && ['married', 'widowed', 'divorced', 'separated'].includes(x.marital));
      if (youngMar.length) {
        const MAR_BN = { married: 'বিবাহিত', widowed: 'বিধবা/বিপত্নীক', divorced: 'তালাকপ্রাপ্ত', separated: 'পৃথক' };
        const whoY = youngMar.map(x => `${nm(x)} (${U.toBn(x.age)} বছর) — ${MAR_BN[x.marital]}`).join('; ');
        add('D-13', youngMar.some(x => x.age < 15) ? 'MAJOR' : 'MINOR', D.SRC_DC, 'বয়স ও জন্মতারিখ', `১৮ বছরের কম বয়সী সদস্যকে বিবাহিত দেখানো হয়েছে: ${whoY}।`, 'খানায় সরেজমিনে গিয়ে সদস্যের বয়স ও বৈবাহিক অবস্থা পুনঃযাচাই করুন।', D.WHO_FIELD);
      }
      if (rec.head_age_band && holderAge !== null) {
        const [lo, hi] = rec.head_age_band;
        if (holderAge < lo || holderAge > hi) {
          const band = hi < 200 ? `${U.toBn(lo)}–${U.toBn(hi)}` : `${U.toBn(lo)}+`;
          add('L-3.6', 'MINOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `পিএমটি অংশে খানা প্রধানের বয়স ${band} বছর লেখা, কিন্তু আবেদনকারীর বয়স ${U.toBn(holderAge)}।`, 'খানা প্রধান অন্য কেউ হলে কিছু করার নেই; আবেদনকারীই খানা প্রধান হলে বয়স-শ্রেণি সংশোধন করুন।');
        }
      }
      const badIds = [], memIds = [];
      for (const x of rec.members) {
        if (x.id_no) {
          memIds.push(x.id_no);
          const badNid = x.id_type === 'NID' && ![10, 13, 17].includes(x.id_no.length);
          const badBrn = x.id_type === 'BRN' && x.id_no.length !== 17;
          const badUnk = !x.id_type && ![10, 13, 17].includes(x.id_no.length);
          if (badNid || badBrn || badUnk) badIds.push(`${nm(x)}: ${x.id_type === 'BRN' ? 'জন্ম নিবন্ধন' : 'NID'} ${U.toBn(x.id_no.length)} ডিজিট`);
        }
      }
      if (rec.nid && !rec.members.some(m => m.id_no === rec.nid)) {
        if (rec.id_type === 'BRN' ? rec.nid.length !== 17 : ![10, 13, 17].includes(rec.nid.length)) {
          badIds.push(`আবেদনকারী: ${rec.id_type === 'BRN' ? 'জন্ম নিবন্ধন' : 'NID'} ${U.toBn(rec.nid.length)} ডিজিট`);
        }
      }
      if (memIds.length !== new Set(memIds).size) badIds.push('একই খানায় একই পরিচয় নম্বর একাধিকবার');
      if (badIds.length) add('L-3.7', 'MAJOR', D.SRC_DC, 'নাম ও পরিচয় নম্বর', `পরিচয় নম্বরে ত্রুটি — ${badIds.join('; ')}।`, 'NID/জন্ম নিবন্ধন সনদ দেখে সঠিক নম্বর বসান।');
      if (rec.nominee_rel === 'self') add('L-3.7', 'MINOR', D.SRC_DC, 'নমিনি', 'আবেদনকারী নিজেকেই নমিনি করেছেন (সম্পর্ক: নিজ)।', 'পরিবারের অন্য একজন প্রাপ্তবয়স্ক সদস্যকে নমিনি করে সংশোধন করুন।');
      const noBrn = rec.members.filter(x => x.id_type === 'BRN' && !x.id_no).map(nm);
      if (noBrn.length) notes.push(`জন্ম নিবন্ধন নম্বর নেই: ${noBrn.join(', ')}`);
    });

    // Module 4, 5, 6
    safeMod('M4-6', () => {
      if (rec.abroad >= 1 && rec.remittance === false) {
        add('L-4.1', 'MAJOR', D.SRC_HH, 'পেশা, আয় ও সম্পদ', `পরিবারের ${U.toBn(rec.abroad)} জন সদস্য বিদেশে থাকেন, অথচ গত ২ বছরে কোনো রেমিট্যান্স আসেনি বলা হয়েছে।`, 'প্রবাসী সদস্য কবে গেছেন ও অর্থ পাঠান কি না জেনে রেমিট্যান্সের উত্তর নিশ্চিত বা সংশোধন করুন।');
      }
      if (rec.assets_blank) notes.push('পরিসম্পদের প্রশ্নে একটিও উত্তর দেওয়া নেই — প্রশ্নটি সম্ভবত করা হয়নি');
      if ((rec.mobile || (holder && holder.mobile) || rec.mfs_number) && !rec.assets_blank && !rec.assets.has('mobile')) {
        add('L-5.4', 'MINOR', D.SRC_DC, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', "আবেদনকারীর মোবাইল নম্বর দেওয়া আছে, অথচ পরিসম্পদে 'মোবাইল ফোন' টিক দেওয়া নেই।", "পরিসম্পদের তালিকায় 'মোবাইল ফোন' যোগ করুন।");
      }
      if (subDt && (subDt.getHours() >= 22 || subDt.getHours() < 6)) {
        const tmPart = U.clean(rec.app_dt_raw).split(' ').slice(1).join(' ') || rec.app_dt_raw;
        add('T-2', 'MINOR', D.SRC_DC, 'আবেদন জমার সময়', `আবেদন জমা হয়েছে রাতে (${tmPart})।`, 'তথ্য সংগ্রহকারীর কাছে জেনে নিন তথ্য কখন নেওয়া হয়েছিল; প্রয়োজনে খানায় গিয়ে তথ্য নিশ্চিত করুন।', D.WHO_FIELD);
      }
      const jan1 = rec.members.filter(x => x.dob && x.dob.d && x.dob.m === 1 && x.dob.day === 1);
      if (jan1.length >= 3) notes.push(`${U.toBn(jan1.length)} জন সদস্যের জন্মতারিখ ০১ জানুয়ারি — অনুমানে বসানো হয়ে থাকতে পারে`);
      if (rec.money_total !== null && rec.money_sum > 0 && rec.money_sum !== rec.money_total) {
        add('L-5.7', 'MINOR', D.SRC_DC, 'অর্থ ব্যবহারের পরিকল্পনা', `অর্থ ব্যবহারের মোট ${U.tkBn(rec.money_total)} টাকা লেখা, কিন্তু খাতগুলোর যোগফল ${U.tkBn(rec.money_sum)} টাকা।`, 'খাতগুলোর অঙ্ক ও মোট মিলিয়ে সংশোধন করুন।');
      }
      if (rec.district && rec.perm_district && !U.sameDistrict(rec.district, rec.perm_district)) {
        notes.push('বর্তমান ও স্থায়ী ঠিকানা ভিন্ন জেলায় (অভ্যন্তরীণ অভিবাসী পরিবার — শুধু প্রেক্ষাপট)');
      }
    });

    // Module 9: N-1, E-1..E-4, F-1, T-1, NM-1, AC-1
    safeMod('M9', () => {
      const idYear = no => {
        if (!no || no.length !== 17 || !/^\d{4}/.test(no)) return null;
        const y = +no.slice(0, 4);
        return (y >= 1900 && y <= refYear + 1) ? y : null;
      };
      for (const x of rec.members) {
        const y = idYear(x.id_no);
        if (y && x.dob && x.dob.y && y !== x.dob.y) {
          const kind = x.id_type === 'NID' ? 'NID' : 'জন্ম নিবন্ধন';
          add('N-1', 'MAJOR', D.SRC_DC, 'নাম ও পরিচয় নম্বর', `${nm(x)}-এর ${kind} নম্বর ${U.toBn(y)} সাল দিয়ে শুরু, কিন্তু জন্মতারিখ ${U.toBn(x.dob.y)} সালের।`, `${kind} সনদ দেখে জন্মতারিখ অথবা নম্বর সংশোধন করুন।`);
        }
      }
      if (rec.nid && rec.dob && rec.dob.y && !rec.members.some(m => m.id_no === rec.nid)) {
        const y = idYear(rec.nid);
        if (y && y !== rec.dob.y) {
          const kind = rec.id_type === 'BRN' ? 'জন্ম নিবন্ধন' : 'NID';
          add('N-1', 'MAJOR', D.SRC_DC, 'নাম ও পরিচয় নম্বর', `আবেদনকারীর ${kind} নম্বর ${U.toBn(y)} সাল দিয়ে শুরু, কিন্তু জন্মতারিখ ${U.toBn(rec.dob.y)} সালের।`, `${kind} সনদ দেখে জন্মতারিখ অথবা নম্বর সংশোধন করুন।`);
        }
      }
      const nomY = idYear(rec.nominee_id);
      if (nomY && rec.nominee_dob && rec.nominee_dob.y && nomY !== rec.nominee_dob.y) {
        add('N-1', 'MAJOR', D.SRC_DC, 'নাম ও পরিচয় নম্বর', `নমিনি ${rec.nominee_name_bn || rec.nominee_name_en || ''}-এর NID/জন্ম নিবন্ধন ${U.toBn(nomY)} সাল দিয়ে শুরু, কিন্তু জন্মতারিখ ${U.toBn(rec.nominee_dob.y)} সালের।`, 'নমিনির NID/জন্ম নিবন্ধন দেখে জন্মতারিখ অথবা নম্বর সংশোধন করুন।');
      }
      for (const x of rec.members) {
        const lv = U.eduYears(x.education);
        if (lv !== null && x.age !== null && lv >= 1 && x.age < lv + 4) {
          add('E-1', 'MAJOR', D.SRC_DC, 'শিক্ষা', `${nm(x)}-এর বয়স ${U.toBn(x.age)} বছর, অথচ শিক্ষা '${x.education}'।`, 'জন্মতারিখ ও শিক্ষাগত যোগ্যতা যাচাই করে যেটি ভুল সেটি সংশোধন করুন।');
        }
        const illit = /কোনোটিই|পারেন না/.test(x.literacy || '');
        if (illit && lv !== null && lv >= 5) add('E-2', 'MINOR', D.SRC_DC, 'শিক্ষা', `${nm(x)} পড়তে-লিখতে পারেন না বলা হয়েছে, অথচ শিক্ষা '${x.education}'।`, 'সাক্ষরতা বা শিক্ষার যেটি ভুল সেটি সংশোধন করুন।');
        else if (/পড়তে ও লিখতে|পড়তে ও লিখতে/.test(x.literacy || '') && x.age !== null && x.age < 4) add('E-2', 'MINOR', D.SRC_DC, 'শিক্ষা', `${nm(x)} (${U.toBn(x.age)} বছর) পড়তে ও লিখতে পারেন বলা হয়েছে।`, 'শিশুর সাক্ষরতার উত্তর সংশোধন করুন।');
        if (x.student === true && x.age !== null && x.age < 3) add('E-3', 'MINOR', D.SRC_DC, 'শিক্ষা', `${nm(x)} (${U.toBn(x.age)} বছর)-কে বর্তমানে শিক্ষার্থী দেখানো হয়েছে।`, "জন্মতারিখ বা 'বর্তমানে শিক্ষার্থী' উত্তর সংশোধন করুন।");
      }
      const spLv = spouseMem ? U.eduYears(spouseMem.education) : null;
      if (spouseMem && spLv !== null && /13|১৩/.test(U.toEn(rec.spouse_edu) + rec.spouse_edu) && spLv < 10) {
        add('E-4', 'MINOR', D.SRC_DC, 'শিক্ষা', `পিএমটি অংশে স্বামী/স্ত্রীর শিক্ষা '${rec.spouse_edu}', কিন্তু সদস্য-তালিকায় ${nm(spouseMem)}-এর শিক্ষা '${spouseMem.education}'।`, 'স্বামী/স্ত্রীর প্রকৃত শিক্ষা জেনে পিএমটি অংশ অথবা সদস্য-তালিকা সংশোধন করুন।');
      }
      if (hGen && spouseMem && ['M', 'F'].includes(hGen) && spouseMem.gender === hGen) {
        add('F-1', 'MAJOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `আবেদনকারী ${nm(holder) || rec.name_bn || ''} ও স্বামী/স্ত্রী ${nm(spouseMem)} দুজনকেই ${hGen === 'F' ? 'নারী' : 'পুরুষ'} দেখানো হয়েছে।`, 'সদস্যের লিঙ্গ অথবা সম্পর্ক সংশোধন করুন।');
      }
      const wrongT = [];
      for (const x of rec.members) {
        const tg = U.titleGender(x.name_bn) || U.titleGender(x.name_en);
        if (tg && ['M', 'F'].includes(x.gender) && tg !== x.gender) wrongT.push(`${nm(x)} (${x.gender === 'F' ? 'নারী' : 'পুরুষ'})`);
      }
      if (!holder && rec.gender) {
        const tgH = U.titleGender(rec.name_bn) || U.titleGender(rec.name_en);
        if (tgH && tgH !== rec.gender) wrongT.push(`আবেদনকারী (${rec.gender === 'F' ? 'নারী' : 'পুরুষ'})`);
      }
      for (const [wLbl, bnN, enN, expG] of [['পিতা', rec.father_bn, rec.father_en, 'M'], ['মাতা', rec.mother_bn, rec.mother_en, 'F']]) {
        const tg = U.titleGender(bnN) || U.titleGender(enN);
        if (tg && tg !== expG) wrongT.push(`${wLbl}: ${bnN || enN}`);
      }
      if (wrongT.length) add('T-1', 'MINOR', D.SRC_DC, 'নাম ও পরিচয় নম্বর', `নামের পদবি লিঙ্গের সাথে মেলে না: ${wrongT.join('; ')} ('মোঃ' পুরুষবাচক, 'মোছাঃ/মোসাঃ' নারীবাচক)।`, 'NID দেখে নামের বানান বা লিঙ্গ সংশোধন করুন।');
      if (rec.nominee_id) {
        const nomMem = rec.members.find(x => x.id_no && x.id_no === rec.nominee_id);
        if (nomMem && rec.nominee_dob && rec.nominee_dob.d && nomMem.dob && nomMem.dob.d) {
          if (nomMem.dob.y !== rec.nominee_dob.y || nomMem.dob.m !== rec.nominee_dob.m || nomMem.dob.day !== rec.nominee_dob.day) {
            add('NM-1', 'MINOR', D.SRC_DC, 'নমিনি', `নমিনি ও সদস্য ${nm(nomMem)}-এর NID এক, কিন্তু জন্মতারিখ আলাদা লেখা।`, 'NID দেখে সঠিক জন্মতারিখ দুই জায়গায় একই করুন।');
          }
        }
        if (rec.nominee_rel === 'spouse' && spouseMem && spouseMem.id_no && spouseMem.id_no !== rec.nominee_id) {
          add('NM-1', 'MINOR', D.SRC_DC, 'নমিনি', `নমিনিকে স্বামী/স্ত্রী বলা হয়েছে, কিন্তু নমিনির NID সদস্য-তালিকায় ${nm(spouseMem)}-এর NID-এর সাথে মেলে না।`, 'নমিনির NID অথবা সম্পর্ক সংশোধন করুন।');
        }
      }
      if (rec.account_name && (rec.name_bn || rec.name_en)) {
        const s1 = Math.max(
          rec.name_bn ? U.seqRatio(U.skel(rec.account_name), U.skel(rec.name_bn)) : 0,
          rec.name_en ? U.seqRatio(U.clean(rec.account_name).toUpperCase(), U.clean(rec.name_en).toUpperCase()) : 0
        );
        if (s1 < 0.6) add('AC-1', 'MINOR', D.SRC_HH, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', `হিসাবের নাম '${rec.account_name}', কিন্তু আবেদনকারী '${rec.name_bn || rec.name_en}'।`, 'হিসাবের কাগজ দেখে হিসাবের নাম বা নম্বর সংশোধন করুন।');
      }
    });

    // Module 10: D-1 to D-12
    safeMod('M10', () => {
      if (rec.age_field !== null && rec.dob && rec.dob.d) {
        const realA = U.ageOn(rec.dob.d, refDate);
        if (realA !== null && Math.abs(realA - rec.age_field) >= 2) {
          add('D-1', 'MINOR', D.SRC_DC, 'বয়স ও জন্মতারিখ', `আবেদনকারীর বয়স লেখা ${U.toBn(rec.age_field)} বছর, কিন্তু জন্মতারিখ অনুযায়ী বয়স ${U.toBn(realA)} বছর।`, 'NID দেখে জন্মতারিখ ও বয়স সংশোধন করুন।');
        }
      }
      const d2All = [];
      const dobPeople = rec.members.map(x => [nm(x), x.dob]);
      if (!holder && rec.dob && (rec.dob.d || rec.dob.imp)) dobPeople.push(['আবেদনকারী', rec.dob]);
      if (rec.nominee_dob && (rec.nominee_dob.d || rec.nominee_dob.imp)) dobPeople.push([`নমিনি ${rec.nominee_name_bn || rec.nominee_name_en || ''}`.trim(), rec.nominee_dob]);
      for (const [pn, dob] of dobPeople) {
        if (!dob) continue;
        if (dob.imp) d2All.push(`${pn}: জন্মতারিখটি ক্যালেন্ডারে নেই`);
        else if (dob.d) {
          if (dob.d > refDate) d2All.push(`${pn}: জন্মতারিখ আবেদনের তারিখের পরে`);
          if ((refYear - dob.y) > 110) d2All.push(`${pn}: বয়স ১১০ বছরের বেশি`);
        }
      }
      if (d2All.length) add('D-2', 'MAJOR', D.SRC_DC, 'বয়স ও জন্মতারিখ', `অবাস্তব জন্মতারিখ — ${d2All.join('; ')}।`, 'জন্ম নিবন্ধন/NID দেখে সঠিক জন্মতারিখ বসান।');
      const d3Kids = rec.members.filter(x => x.id_type === 'NID' && x.id_no && x.age !== null && x.age < 16);
      if (d3Kids.length) add('D-3', 'MAJOR', D.SRC_DC, 'নাম ও পরিচয় নম্বর', `১৬ বছরের কম বয়সীর নামে NID দেওয়া: ${d3Kids.map(x => `${nm(x)} (${U.toBn(x.age)} বছর)`).join(', ')}।`, 'জন্মতারিখ ও পরিচয় নম্বর যাচাই করে জন্ম নিবন্ধন নম্বর বা সঠিক জন্মতারিখ বসান।');
      if (spouseMem && hMar === 'single') {
        add('D-6', 'MAJOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `আবেদনকারীকে অবিবাহিত দেখানো হয়েছে, অথচ সদস্য-তালিকায় স্বামী/স্ত্রী ${nm(spouseMem)} আছেন।`, 'আবেদনকারীর বৈবাহিক অবস্থা অথবা সদস্যের সম্পর্ক সংশোধন করুন।');
      } else if (spouseMem && hMar === 'married' && ['single', 'widowed', 'divorced', 'separated'].includes(spouseMem.marital)) {
        add('D-6', 'MINOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `আবেদনকারী বিবাহিত, কিন্তু স্বামী/স্ত্রী ${nm(spouseMem)}-এর বৈবাহিক অবস্থা ভিন্ন লেখা।`, "স্বামী/স্ত্রীর বৈবাহিক অবস্থা 'বিবাহিত' করে সংশোধন করুন।");
      }
      const seenMem = new Map(), d7Dups = [];
      for (const x of rec.members) {
        const nk = U.skel(x.name_bn || x.name_en), dk = x.dob && x.dob.d ? `${x.dob.y}-${x.dob.m}-${x.dob.day}` : '';
        if (nk && dk) {
          const mk = `${nk}|${dk}`;
          if (seenMem.has(mk)) d7Dups.push(`লাইন ${U.toBn(seenMem.get(mk))} ও লাইন ${U.toBn(x.line)}: ${nm(x)}`);
          else seenMem.set(mk, x.line);
        }
      }
      if (d7Dups.length) add('D-7', 'MAJOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `একই সদস্য দুবার লেখা — ${d7Dups.join('; ')}।`, 'অতিরিক্ত লাইনটি মুছে সদস্য সংখ্যা সংশোধন করুন।');
      const d8Nums = [['আবেদনকারী', rec.mobile]];
      for (const x of rec.members) { if (x.mobile && x.mobile !== rec.mobile) d8Nums.push([nm(x), x.mobile]); }
      if (rec.mfs_number && rec.mfs_number !== rec.mobile) d8Nums.push(['MFS হিসাব', rec.mfs_number]);
      const d8Bad = d8Nums.filter(([, no]) => no && U.phoneProblem(no)).map(([w, no]) => `${w}: ${U.toBn(no)}`);
      if (d8Bad.length) add('D-8', 'MINOR', D.SRC_DC, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', `মোবাইল নম্বর সঠিক নয় বা বানানো মনে হয় — ${d8Bad.join('; ')}।`, 'আবেদনকারীর কাছ থেকে সঠিক মোবাইল নম্বর নিয়ে বসান।');
      const d9Names = [['আবেদনকারী', rec.name_bn], ['আবেদনকারী (ইংরেজি)', rec.name_en], ['পিতা', rec.father_bn], ['মাতা', rec.mother_bn], ['নমিনি', rec.nominee_name_bn], ...rec.members.map(x => [`সদস্য লাইন ${U.toBn(x.line)}`, x.name_bn || x.name_en])];
      const d9Junk = d9Names.filter(([, v]) => v && U.isPlaceholder(v)).map(([w, v]) => `${w}: '${v}'`);
      if (d9Junk.length) add('D-9', 'MAJOR', D.SRC_DC, 'নাম ও পরিচয় নম্বর', `নামের ঘরে অর্থহীন লেখা — ${d9Junk.join('; ')}।`, 'NID/জন্ম নিবন্ধন দেখে সঠিক নাম বসান।');
      const d10Dis = [];
      for (const x of rec.members) {
        const hasT = Boolean(x.disability_type) && !U.isNA(x.disability_type);
        if (x.disabled === true && !hasT && rec.members.some(m => m.disability_type)) d10Dis.push(`${nm(x)}: প্রতিবন্ধী 'হ্যাঁ', কিন্তু ধরন লেখা নেই`);
        else if (x.disabled === false && hasT) d10Dis.push(`${nm(x)}: প্রতিবন্ধী 'না', কিন্তু ধরন '${x.disability_type}' লেখা`);
      }
      if (d10Dis.length) add('D-10', 'MINOR', D.SRC_DC, 'সদস্য ও পরিবারের তথ্য', `${d10Dis.join('; ')}।`, 'প্রতিবন্ধিতার উত্তর ও ধরন মিলিয়ে সংশোধন করুন।');
      if (rec.fuel === 'lpg' && rec.lpg_kg === 0) add('D-11', 'MINOR', D.SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', 'রান্নার প্রধান জ্বালানি এলপিজি, অথচ মাসে এলপিজি ব্যবহার ০ কেজি লেখা।', 'মাসিক এলপিজি ব্যবহার বা জ্বালানির ধরন সংশোধন করুন।');
      const farmAssets = ['pump', 'tiller'].filter(x => rec.assets.has(x));
      const isFarming = rec.members.some(x => x.livelihood === 'farming') || rec.laborer === 'agri' || rec.laborer === 'both';
      if (farmAssets.length && rec.land === 'none' && !isFarming) {
        add('D-12', 'MINOR', D.SRC_HH, 'পেশা, আয় ও সম্পদ', `পরিবারের জমি নেই, কেউ কৃষিকাজে নেই, অথচ ${farmAssets.map(x => D.ASSET_BN[x]).join(', ')} আছে।`, 'সম্পদটি সরেজমিনে দেখে জমি, পেশা বা পরিসম্পদের উত্তর সংশোধন করুন।');
      }
    });

    // Module 11: X-1, X-2, X-4, A-1, X-5
    safeMod('M11', () => {
      const x1Pairs = [['আবেদনকারী', rec.name_bn, rec.name_en], ['পিতা', rec.father_bn, rec.father_en], ['মাতা', rec.mother_bn, rec.mother_en], ['নমিনি', rec.nominee_name_bn, rec.nominee_name_en], ...rec.members.filter(x => x.rel !== 'self').map(x => [`সদস্য লাইন ${U.toBn(x.line)}`, x.name_bn, x.name_en])];
      const x1Odd = [];
      for (const [who_, bn_, en_] of x1Pairs) {
        if (!bn_ || !en_ || U.isNA(bn_) || U.isNA(en_)) continue;
        const sm = U.nameMatch(bn_, en_);
        if (sm !== null && sm < 0.65) x1Odd.push(`${who_}: '${bn_}' / '${en_}'`);
      }
      if (x1Odd.length) add('X-1', 'MINOR', D.SRC_DC, 'নাম ও পরিচয় নম্বর', `বাংলা ও ইংরেজি নাম মেলে না — ${x1Odd.slice(0, 4).join('; ')}${x1Odd.length > 4 ? '…' : ''}।`, 'NID/জন্ম নিবন্ধন দেখে বাংলা ও ইংরেজি নাম একই ব্যক্তির করে সংশোধন করুন।');
      const homeDists = [rec.district, rec.perm_district].filter(Boolean);
      if (rec.branch_name && homeDists.length && /ব্যাংক/.test(rec.account_type || '')) {
        const bd = U.branchDistrict(rec.branch_name);
        if (bd && !homeDists.some(d => U.sameDistrict(bd, d))) add('X-2', 'MINOR', D.SRC_DC, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', `ব্যাংক শাখা '${rec.branch_name}' ${bd} জেলার, কিন্তু খানার ঠিকানা ${homeDists[0]} জেলায়।`, 'আবেদনকারীর কাছে জেনে শাখার নাম নিশ্চিত করুন; ভুল হলে সঠিক শাখা বসান।');
      }
      if (rec.nominee_addr && homeDists.length) {
        const nd = U.addressDistrict(rec.nominee_addr);
        if (nd && !homeDists.some(d => U.sameDistrict(nd, d))) add('X-4', 'INFO', D.SRC_NONE, 'নমিনি', `নমিনির ঠিকানা ${nd} জেলার, কিন্তু খানা ${homeDists[0]} জেলায়।`, 'শুধু জেনে নিন নমিনি কোথায় থাকেন; ঠিকানা ভুল হলে সংশোধন করুন।', D.WHO_FIELD);
      }
      const addrText = U.clean(rec.address);
      let addrRest = [];
      if (addrText && !U.isNA(addrText)) {
        const adminSk = new Set();
        for (const a of [rec.division, rec.district, rec.upazila, rec.union, rec.ward]) {
          if (!a) continue;
          for (const w of a.split(/[\s(),/-]+/)) { const s = U.skel(w); if (s.length >= 2) adminSk.add(s); }
        }
        const genericSk = new Set(['নং', 'নম্বর', 'ওয়ার্ড', 'ইউনিয়ন', 'উপজেলা', 'জেলা', 'সদর', 'পৌরসভা', 'সিটি', 'কর্পোরেশন', 'বাংলাদেশ', 'পোস্ট', 'ডাকঘর', 'থানা', 'গ্রাম', 'মহল্লা', 'পাড়া', 'রোড', 'বাড়ি'].map(U.skel));
        for (const w of U.toEn(addrText).split(/[\s,;:।/()\-]+/)) {
          if (!w || /^\d+$/.test(w)) continue;
          const sw = U.skel(w);
          if (!adminSk.has(sw) && !genericSk.has(sw) && (sw.length >= 2 || w.length >= 2)) addrRest.push(w);
        }
      }
      if (!addrRest.length) add('A-1', 'MINOR', D.SRC_DC, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', `বর্তমান ঠিকানা অসম্পূর্ণ — শুধু '${addrText || 'ফাঁকা'}' লেখা; গ্রাম/পাড়া/বাড়ির পরিচয় নেই।`, 'গ্রাম/মহল্লা, পাড়া ও বাড়ির পরিচয় যোগ করে ঠিকানা সম্পূর্ণ করুন।');
      const eduMoney = rec.money_items.filter(([lab]) => /শিক্ষা/.test(lab || '')).reduce((s, [, a]) => s + (a || 0), 0);
      const hasPupil = rec.members.some(x => x.student === true || (['child', 'grandchild', 'sibling_child'].includes(x.rel) && x.age !== null && x.age <= 25));
      if (eduMoney > 500 && rec.members.length > 0 && !hasPupil) {
        add('X-5', 'MINOR', D.SRC_HH, 'অর্থ ব্যবহারের পরিকল্পনা', `অর্থ ব্যবহারের পরিকল্পনায় 'সন্তানের শিক্ষা' খাতে ${U.tkBn(eduMoney)} টাকা, অথচ সদস্য-তালিকায় কোনো সন্তান বা শিক্ষার্থী নেই।`, 'আবেদনকারীর সাথে কথা বলে খাতটি নিশ্চিত করুন; প্রয়োজনে সংশোধন করুন।');
      }
    });

    // Scoring & Base Verdict
    const hhScore = Math.min(100, findings.filter(f => f.src === D.SRC_HH).reduce((s, f) => s + f.pts, 0));
    const dcScore = Math.min(100, findings.filter(f => f.src === D.SRC_DC).reduce((s, f) => s + f.pts, 0));
    const score = Math.round(Math.min(100, Math.max(hhScore, dcScore) + 0.25 * Math.min(hhScore, dcScore)));
    let status = (findings.some(f => f.sev === 'CRITICAL') || score >= 60) ? 'SERIOUS_CONFLICT'
      : ((findings.some(f => f.sev === 'MAJOR') || score >= 25) ? 'FIELD_VERIFICATION' : 'NO_ISSUE_FOUND');

    // Local Batch Checks (B-1, B-2, B-3, B-7, B-8, B-NID — localStorage up to 500)
    const redReasons = [];
    safeMod('Batch', () => {
      let hist = [];
      try { hist = JSON.parse(localStorage.getItem(D.HKEY) || '[]'); } catch (e) {}
      const ansVec = [
        ...[rec.wall, rec.roof, rec.floor, rec.toilet, rec.water, rec.fuel, rec.electricity, rec.tenure, rec.location, rec.land, rec.laborer, rec.remittance, rec.dining, rec.kitchen, rec.rooms, rec.hh_size, rec.children, rec.head_age_band ? rec.head_age_band.join('-') : '', rec.head_edu, rec.spouse_edu, '', '', rec.abroad, rec.lpg_kg, rec.money_total].map(v => (v === null || v === undefined || v === '') ? '' : String(v)),
        ...D.ASSET_KEYS.map(a => rec.assets_blank ? '' : (rec.assets.has(a) ? '1' : '0')),
        ...Array.from({ length: 6 }, (_, i) => {
          const m = rec.members[i] || null;
          return ['rel', 'gender', 'age', 'marital', 'education', 'livelihood', 'income'].map(f => {
            const v = m ? m[f] : null;
            return (v === null || v === undefined || v === '') ? '' : String(v);
          });
        }).flat()
      ];
      const allNids = [...new Set([rec.nid, ...rec.members.map(m => m.id_no)].filter(x => x && x.length >= 10))];
      const allMobs = [...new Set([rec.mobile, rec.mfs_number, ...rec.members.map(m => m.mobile)].filter(x => x && x.length >= 11))];
      const allAccs = [];
      if (rec.account_no && rec.account_no.length >= 6) allAccs.push(['ব্যাংক হিসাব', U.simpleHash(rec.account_no), rec.account_no.slice(-4)]);
      if (rec.mfs_number && rec.mfs_number.length >= 11) allAccs.push(['MFS হিসাব', U.simpleHash(rec.mfs_number), rec.mfs_number.slice(-4)]);
      const fKey = U.personKey(rec.father_bn || rec.father_en), mKey = U.personKey(rec.mother_bn || rec.mother_en);
      const wardKey = [U.skel(rec.district), U.skel(rec.upazila), U.skel(rec.union), U.toEn(rec.ward).replace(/\D/g, '')].filter(Boolean).join('|');
      const curKey = {
        app_id: rec.app_id, ward: wardKey, ts: subDt ? subDt.getTime() : 0,
        nids: allNids.map(n => [U.simpleHash(n), n.slice(-4)]), accs: allAccs,
        mobs: allMobs.map(m => [U.simpleHash(m), m.slice(-4)]),
        par_h: (fKey && mKey) ? U.simpleHash(`${fKey}|${mKey}`) : '', vec: ansVec
      };
      const others = hist.filter(h => h.app_id && h.app_id !== curKey.app_id);
      const addBatch = (code, sev, cat, prob, act, redLabel = null) => {
        findings.push({ code, sev, src: D.SRC_DC, cat, prob, act, who: D.WHO_BATCH, pts: 0 });
        if (redLabel) {
          if (!redReasons.includes(redLabel)) redReasons.push(redLabel);
          if (sev === 'CRITICAL' || sev === 'MAJOR') status = 'SERIOUS_CONFLICT';
          else if (status === 'NO_ISSUE_FOUND') status = 'FIELD_VERIFICATION';
        } else if ((sev === 'CRITICAL' || sev === 'MAJOR') && status === 'NO_ISSUE_FOUND') status = 'FIELD_VERIFICATION';
      };

      for (const [kind, hv, l4] of curKey.accs) {
        const hitIds = others.filter(o => (o.accs || []).some(([ok, oh]) => ok === kind && oh === hv)).map(o => o.app_id);
        if (hitIds.length) addBatch('B-2', 'CRITICAL', 'অন্য আবেদনের সাথে মিল', `🚩 একই ${kind} নম্বর (…${U.toBn(l4)}) আরও ${U.toBn(hitIds.length)}টি খানার আবেদনে দেওয়া (আইডি: ${hitIds.slice(0, 4).map(U.toBn).join(', ')})।`, 'হিসাবটি কার নামে তা কাগজ দেখে নিশ্চিত করুন।', 'একই হিসাব নম্বর একাধিক খানায়');
      }
      for (const [hv, l4] of curKey.mobs) {
        const hitIds = others.filter(o => (o.mobs || []).some(([oh]) => oh === hv)).map(o => o.app_id);
        if (hitIds.length) addBatch('B-7', hitIds.length >= 3 ? 'MAJOR' : 'MINOR', 'অন্য আবেদনের সাথে মিল', `মোবাইল নম্বর (…${U.toBn(l4)}) আরও ${U.toBn(hitIds.length)}টি খানার আবেদনে দেওয়া (আইডি: ${hitIds.slice(0, 4).map(U.toBn).join(', ')})।`, 'নম্বরটি কার তা জেনে আবেদনকারীর নিজ/পরিবারের নম্বর বসান।');
      }
      if (curKey.par_h && curKey.ward) {
        const hitIds = others.filter(o => o.ward === curKey.ward && o.par_h === curKey.par_h).map(o => o.app_id);
        if (hitIds.length) addBatch('B-3', 'MAJOR', 'অন্য আবেদনের সাথে মিল', `একই ওয়ার্ডে একই পিতা-মাতার সন্তান আরও ${U.toBn(hitIds.length)}টি আবেদনে আবেদনকারী (আইডি: ${hitIds.slice(0, 4).map(U.toBn).join(', ')})।`, 'খানাগুলোর আলাদা রান্না/সংসার আছে কি না সরেজমিনে দেখুন।');
      }
      if (curKey.ts && curKey.ward) {
        const wardApps = [curKey, ...others.filter(o => o.ward === curKey.ward && o.ts)].sort((a, b) => a.ts - b.ts);
        let bestCluster = [];
        for (let a = 0; a < wardApps.length; a++) {
          let b = a;
          while (b + 1 < wardApps.length && (wardApps[b + 1].ts - wardApps[a].ts) / 60000 < 20) b++;
          if (b - a + 1 >= 3) {
            const slice = wardApps.slice(a, b + 1);
            if (slice.some(x => x.app_id === curKey.app_id) && slice.length > bestCluster.length) bestCluster = slice;
          }
        }
        if (bestCluster.length >= 3) {
          const othIds = bestCluster.filter(x => x.app_id !== curKey.app_id).map(x => x.app_id);
          addBatch('B-1', 'MINOR', 'আবেদন জমার সময়', `🚩 একই ওয়ার্ডে ২০ মিনিটের মধ্যে একসাথে ${U.toBn(bestCluster.length)}টি আবেদন জমা পড়েছে (অন্য আইডি: ${othIds.slice(0, 4).map(U.toBn).join(', ')})।`, 'তথ্য কোথায় বসে নেওয়া হয়েছিল জেনে কয়েকটি খানা যাচাই করুন।', `একই ওয়ার্ডে ২০ মিনিটে ${U.toBn(bestCluster.length)}টি আবেদন`);
        }
      }
      const wardPeers = curKey.ward ? others.filter(o => o.ward === curKey.ward && o.vec && o.vec.length === ansVec.length) : [];
      let mask = null;
      if (wardPeers.length >= 9) {
        const allV = [ansVec, ...wardPeers.map(o => o.vec)];
        mask = ansVec.map((_, idx) => {
          const col = allV.map(v => v[idx]).filter(x => x !== '');
          if (!col.length) return false;
          const cnt = {}; let mx = 0;
          for (const x of col) { cnt[x] = (cnt[x] || 0) + 1; if (cnt[x] > mx) mx = cnt[x]; }
          return (mx / col.length) < 0.9;
        });
      }
      const curNonEmpty = ansVec.filter(x => x !== '').length;
      const needComp = mask ? Math.max(15, Math.floor(mask.filter(Boolean).length / 2)) : Math.min(40, Math.max(15, Math.floor(curNonEmpty * 0.7)));
      const nearHits = [];
      for (const o of wardPeers) {
        let comp = 0, eq = 0;
        for (let i = 0; i < ansVec.length; i++) {
          if (mask && !mask[i]) continue;
          if (!ansVec[i] && !o.vec[i]) continue;
          comp++;
          if (ansVec[i] === o.vec[i]) eq++;
        }
        if (comp >= needComp && (eq / comp) >= 0.85) nearHits.push([eq / comp, o.app_id]);
      }
      if (nearHits.length) {
        nearHits.sort((a, b) => b[0] - a[0]);
        const topPct = nearHits[0][0], isRed = topPct >= 0.95;
        addBatch('B-8', isRed ? 'CRITICAL' : 'MAJOR', 'অন্য আবেদনের সাথে মিল', `${isRed ? '🚩 ' : ''}এই ফর্মের ${U.toBn(Math.round(topPct * 100))}% উত্তর আরও ${U.toBn(nearHits.length)}টি ফর্মের সাথে হুবহু এক (আইডি: ${nearHits.slice(0, 4).map(([, id]) => U.toBn(id)).join(', ')})।`, 'ফর্মগুলো পাশাপাশি খুলে মিলিয়ে দেখুন; সরেজমিনে যাচাই করুন।', isRed ? 'প্রায় হুবহু একই ফর্ম' : null);
      }
      for (const [hv, l4] of curKey.nids) {
        const hitIds = others.filter(o => (o.nids || []).some(([oh]) => oh === hv)).map(o => o.app_id);
        if (hitIds.length) batchNotes.push(`একই NID/জন্ম নিবন্ধন নম্বর (…${U.toBn(l4)}) আরও ${U.toBn(hitIds.length)}টি আবেদনে আছে (আইডি: ${hitIds.slice(0, 4).map(U.toBn).join(', ')}) — যাচাই করুন।`);
      }
      if (curKey.app_id) { try { localStorage.setItem(D.HKEY, JSON.stringify([curKey, ...others].slice(0, 500))); } catch (e) {} }
    });

    const seenProb = new Set();
    const dedupFindings = findings.sort((a, b) => (D.SEV_RANK[a.sev] ?? 9) - (D.SEV_RANK[b.sev] ?? 9)).filter(f => {
      if (seenProb.has(f.prob)) return false;
      seenProb.add(f.prob);
      return true;
    });
    const copyIssuesText = dedupFindings.length
      ? dedupFindings.map((f, i) => `${U.toBn(i + 1)}. ${f.prob} (${f.act})`).join('\n')
      : 'কোনো সমস্যা পাওয়া যায়নি।';

    return {
      findings: dedupFindings, notes, batchNotes, incomeAnalysis,
      hhScore, dcScore, score, status, redReasons, copyIssuesText,
      holder, spouseMem, holderAge, hGen
    };
  };

  KN.rules = { evaluate };
})();
