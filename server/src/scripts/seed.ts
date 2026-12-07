import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { cacheManager } from '../config/redis.js';
import {
  Appointment,
  AuditLog,
  DoctorProfile,
  MedicalRecord,
  PatientProfile,
  PaymentIntent,
  Prescription,
  RefreshToken,
  User,
} from '../models/index.js';
import { hashPassword } from '../services/auth.service.js';
import { normalizeMedicationItem } from '../services/ehr.service.js';
import {
  addDaysToDateStr,
  getDatePartsInTimezone,
  zonedDateTimeToUtc,
} from '../services/scheduling.service.js';
import { buildVideoRoomFields } from '../services/video.service.js';
import type { WorkingShift } from '../types/contracts.js';

function buildSevenDayShifts(): WorkingShift[] {
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) =>
    dayOfWeek === 0
      ? {
          dayOfWeek,
          startTime: '09:00',
          endTime: '15:00',
          breakStart: '12:00',
          breakEnd: '12:30',
          isAvailable: true,
        }
      : {
          dayOfWeek,
          startTime: '08:00',
          endTime: '20:00',
          breakStart: '13:00',
          breakEnd: '14:00',
          isAvailable: true,
        }
  );
}

export async function populatePulseHealthData(
  options: { reset?: boolean } = {}
): Promise<void> {
  const shouldReset = options.reset ?? true;

  if (shouldReset) {
    console.info('[Seed] Clearing existing PulseHealth collections...');
    await Promise.all([
      AuditLog.deleteMany({}),
      RefreshToken.deleteMany({}),
      PaymentIntent.deleteMany({}),
      MedicalRecord.deleteMany({}),
      Prescription.deleteMany({}),
      Appointment.deleteMany({}),
      DoctorProfile.deleteMany({}),
      PatientProfile.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  await Promise.all([
    User.syncIndexes(),
    RefreshToken.syncIndexes(),
    DoctorProfile.syncIndexes(),
    PatientProfile.syncIndexes(),
    Appointment.syncIndexes(),
    PaymentIntent.syncIndexes(),
    Prescription.syncIndexes(),
    MedicalRecord.syncIndexes(),
    AuditLog.syncIndexes(),
  ]);

  const [adminPasswordHash, doctorPasswordHash, patientPasswordHash] = await Promise.all([
    hashPassword('Admin@1234'),
    hashPassword('Doctor@1234'),
    hashPassword('Patient@1234'),
  ]);

  // 1. Seed Admin
  const adminUser = await User.create({
    email: 'admin@pulsehealth.io',
    passwordHash: adminPasswordHash,
    firstName: 'Claire',
    lastName: 'Mercer',
    role: 'admin',
    phone: '+1-212-555-0100',
    timezone: 'America/New_York',
    isActive: true,
  });

  // 2. Seed 10 Doctors (9 verified, 1 pending) — All priced in INR
  const doctorSeeds = [
    {
      email: 'dr.elena@pulsehealth.io',
      firstName: 'Elena',
      lastName: 'Vance',
      phone: '+91-98201-44101',
      specialty: 'Cardiology',
      subSpecialties: ['Preventive Cardiology', 'Hypertension', 'Echocardiography'],
      licenseNumber: 'IN-MH-482910',
      qualifications: ['MD', 'DM Cardiology', 'FACC'],
      yearsOfExperience: 14,
      consultationFee: 1499,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'PulseHeart Pavilion, Bandra West, Mumbai 400050',
      bio: 'Board-certified cardiologist specializing in preventive heart care, lipid management, and arrhythmia diagnostics.',
      languages: ['English', 'Hindi'],
      rating: 4.9,
      reviewCount: 214,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.arjun@pulsehealth.io',
      firstName: 'Arjun',
      lastName: 'Mehta',
      phone: '+91-98202-88120',
      specialty: 'Neurology',
      subSpecialties: ['Migraine & Headache', 'Epilepsy', 'Sleep Disorders'],
      licenseNumber: 'IN-MC-992014',
      qualifications: ['MD', 'DM Neurology', 'AIIMS Fellow'],
      yearsOfExperience: 11,
      consultationFee: 1799,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'Breach Candy Neuro Pavilion, Mumbai 400026',
      bio: 'Neurologist focused on chronic migraine therapeutics, peripheral neuropathy, and evidence-based neuro-rehabilitation.',
      languages: ['English', 'Hindi', 'Marathi'],
      rating: 4.9,
      reviewCount: 167,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.maya@pulsehealth.io',
      firstName: 'Maya',
      lastName: 'Patel',
      phone: '+91-98250-77431',
      specialty: 'Dermatology',
      subSpecialties: ['Clinical Dermatology', 'Eczema & Psoriasis', 'Teledermatology'],
      licenseNumber: 'IN-GJ-774312',
      qualifications: ['MBBS', 'MD Dermatology', 'MRCP'],
      yearsOfExperience: 9,
      consultationFee: 999,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'C.G. Road Skin & Laser Center, Ahmedabad 380009',
      bio: 'Consultant dermatologist delivering high-resolution clinical skin assessments, acne protocols, and autoimmune skin care.',
      languages: ['English', 'Gujarati', 'Hindi'],
      rating: 4.8,
      reviewCount: 142,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.marcus@pulsehealth.io',
      firstName: 'Marcus',
      lastName: 'Thorne',
      phone: '+91-98111-63928',
      specialty: 'Internal Medicine',
      subSpecialties: ['Metabolic Health', 'Diabetes Care', 'Primary Care'],
      licenseNumber: 'IN-DL-639281',
      qualifications: ['MD', 'FACP'],
      yearsOfExperience: 16,
      consultationFee: 799,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'Vasant Kunj Health Tower, New Delhi 110070',
      bio: 'Primary care internist focused on longitudinal metabolic wellness, thyroid management, and chronic disease prevention.',
      languages: ['English', 'Hindi'],
      rating: 4.7,
      reviewCount: 289,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.kavya@pulsehealth.io',
      firstName: 'Kavya',
      lastName: 'Iyer',
      phone: '+91-98450-11294',
      specialty: 'Orthopedics',
      subSpecialties: ['Sports Injuries', 'Joint Preservation', 'Spine Care'],
      licenseNumber: 'IN-KA-319402',
      qualifications: ['MBBS', 'MS Orthopedics', 'FASM'],
      yearsOfExperience: 12,
      consultationFee: 1299,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'Indiranagar Ortho & Rehab Clinic, Bengaluru 560038',
      bio: 'Orthopedic surgeon specializing in non-surgical sports rehabilitation, arthroscopy, and posture ergonomics.',
      languages: ['English', 'Kannada', 'Tamil'],
      rating: 4.9,
      reviewCount: 193,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.rohan@pulsehealth.io',
      firstName: 'Rohan',
      lastName: 'Kulkarni',
      phone: '+91-98230-55081',
      specialty: 'Gastroenterology',
      subSpecialties: ['GERD & Gut Health', 'Hepatology', 'IBD Care'],
      licenseNumber: 'IN-MH-710293',
      qualifications: ['MD', 'DM Gastroenterology'],
      yearsOfExperience: 10,
      consultationFee: 1399,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'Koregaon Park GI Institute, Pune 411001',
      bio: 'Gastroenterologist specializing in acid reflux, microbiome restoration, fatty liver protocols, and endoscopic care.',
      languages: ['English', 'Marathi', 'Hindi'],
      rating: 4.8,
      reviewCount: 128,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.ananya@pulsehealth.io',
      firstName: 'Ananya',
      lastName: 'Deshmukh',
      phone: '+91-98490-66214',
      specialty: 'Gynecology',
      subSpecialties: ['PCOS & Endocrine Care', 'Prenatal Wellness', 'Preventive OB/GYN'],
      licenseNumber: 'IN-TS-584920',
      qualifications: ['MBBS', 'MS OB/GYN', 'FICOG'],
      yearsOfExperience: 13,
      consultationFee: 1199,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'Jubilee Hills Women Care Suite, Hyderabad 500033',
      bio: 'Women health specialist delivering compassionate prenatal guidance, PCOS metabolic therapy, and preventive screenings.',
      languages: ['English', 'Telugu', 'Hindi'],
      rating: 4.9,
      reviewCount: 245,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.kabir@pulsehealth.io',
      firstName: 'Kabir',
      lastName: 'Malhotra',
      phone: '+91-98104-92341',
      specialty: 'Psychiatry',
      subSpecialties: ['Anxiety & Stress', 'Sleep Medicine', 'Cognitive Behavioral Care'],
      licenseNumber: 'IN-DL-847291',
      qualifications: ['MBBS', 'MD Psychiatry', 'FIPS'],
      yearsOfExperience: 11,
      consultationFee: 1599,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'Greater Kailash Mind & Sleep Clinic, New Delhi 110048',
      bio: 'Consultant psychiatrist combining evidence-based psychopharmacology with structured behavioral wellness plans.',
      languages: ['English', 'Hindi', 'Punjabi'],
      rating: 4.8,
      reviewCount: 176,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.nisha@pulsehealth.io',
      firstName: 'Nisha',
      lastName: 'Menon',
      phone: '+91-98401-33719',
      specialty: 'Ophthalmology',
      subSpecialties: ['Digital Eye Strain', 'Retinal Screening', 'Glaucoma Care'],
      licenseNumber: 'IN-TN-449182',
      qualifications: ['MBBS', 'MS Ophthalmology', 'FRCS'],
      yearsOfExperience: 8,
      consultationFee: 899,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'Adyar Vision Center, Chennai 600020',
      bio: 'Ophthalmologist focused on computer vision syndrome, diabetic retinopathy screening, and dry-eye therapeutics.',
      languages: ['English', 'Malayalam', 'Tamil'],
      rating: 4.7,
      reviewCount: 112,
      verificationStatus: 'verified' as const,
    },
    {
      email: 'dr.sofia@pulsehealth.io',
      firstName: 'Sofia',
      lastName: 'Alvarez',
      phone: '+91-98209-51829',
      specialty: 'Pediatrics',
      subSpecialties: ['Adolescent Medicine', 'Pediatric Allergy', 'Immunizations'],
      licenseNumber: 'IN-KA-518290',
      qualifications: ['MD', 'DCH Pediatrics'],
      yearsOfExperience: 7,
      consultationFee: 1099,
      timezone: 'Asia/Kolkata',
      clinicAddress: 'Koramangala Child Care Hub, Bengaluru 560034',
      bio: 'Pediatric specialist dedicated to family-centered preventative care, respiratory wellness, and developmental milestones.',
      languages: ['English', 'Hindi'],
      rating: 4.8,
      reviewCount: 54,
      verificationStatus: 'pending' as const,
    },
  ];

  const createdDoctors: Array<{
    user: InstanceType<typeof User>;
    profile: InstanceType<typeof DoctorProfile>;
  }> = [];

  for (const d of doctorSeeds) {
    const user = await User.create({
      email: d.email,
      passwordHash: doctorPasswordHash,
      firstName: d.firstName,
      lastName: d.lastName,
      role: 'doctor',
      phone: d.phone,
      timezone: d.timezone,
      isActive: true,
    });

    const profile = await DoctorProfile.create({
      userId: user._id,
      specialty: d.specialty,
      subSpecialties: d.subSpecialties,
      licenseNumber: d.licenseNumber,
      qualifications: d.qualifications,
      yearsOfExperience: d.yearsOfExperience,
      consultationFee: d.consultationFee,
      currency: 'INR',
      bio: d.bio,
      languages: d.languages,
      clinicAddress: d.clinicAddress,
      timezone: d.timezone,
      slotDurationMinutes: 30,
      bufferMinutes: 0,
      rating: d.rating,
      reviewCount: d.reviewCount,
      verificationStatus: d.verificationStatus,
      verifiedAt: d.verificationStatus === 'verified' ? new Date() : undefined,
      verifiedBy: d.verificationStatus === 'verified' ? adminUser._id : undefined,
      verificationNotes:
        d.verificationStatus === 'verified'
          ? 'Board certification and state license verified.'
          : 'Awaiting primary source DEA & state medical board verification.',
      workingShifts: buildSevenDayShifts(),
      blockedDates: [],
    });

    createdDoctors.push({ user, profile });
  }

  // 3. Seed 10 Patients
  const patientSeeds = [
    {
      email: 'patient1@pulsehealth.io',
      firstName: 'Maya',
      lastName: 'Lin',
      phone: '+1-415-555-0111',
      timezone: 'America/New_York',
      dateOfBirth: '1991-06-14',
      gender: 'female' as const,
      bloodGroup: 'A+' as const,
      allergies: ['Penicillin', 'Sulfa Drugs'],
      chronicConditions: ['Mild Essential Hypertension', 'Seasonal Allergic Rhinitis'],
      currentMedications: ['Cetirizine 10mg PRN'],
      insuranceProvider: 'BlueCross BlueShield PPO',
      insurancePolicyNumber: 'BCBS-994218-NY',
      emergencyContact: { name: 'Daniel Lin', relationship: 'Spouse', phone: '+1-415-555-0199' },
      latestVitals: {
        bloodPressure: '128/82 mmHg',
        heartRateBpm: 72,
        temperatureC: 36.7,
        weightKg: 58.4,
        heightCm: 165,
        spo2Percent: 99,
        recordedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      },
    },
    {
      email: 'patient2@pulsehealth.io',
      firstName: 'Liam',
      lastName: 'OConnor',
      phone: '+1-617-555-0112',
      timezone: 'America/New_York',
      dateOfBirth: '1985-11-03',
      gender: 'male' as const,
      bloodGroup: 'O+' as const,
      allergies: ['Latex'],
      chronicConditions: ['Migraine without aura'],
      currentMedications: ['Sumatriptan 50mg PRN'],
      insuranceProvider: 'Aetna Choice POS',
      insurancePolicyNumber: 'AET-773104',
    },
    {
      email: 'patient3@pulsehealth.io',
      firstName: 'Priya',
      lastName: 'Nair',
      phone: '+1-408-555-0113',
      timezone: 'America/Los_Angeles',
      dateOfBirth: '1994-03-22',
      gender: 'female' as const,
      bloodGroup: 'B+' as const,
      allergies: [],
      chronicConditions: ['Atopic Dermatitis'],
      currentMedications: [],
    },
    {
      email: 'patient4@pulsehealth.io',
      firstName: 'Ethan',
      lastName: 'Brooks',
      phone: '+1-312-555-0114',
      timezone: 'America/Chicago',
      dateOfBirth: '1979-08-19',
      gender: 'male' as const,
      bloodGroup: 'AB+' as const,
      allergies: ['Aspirin'],
      chronicConditions: ['Type 2 Diabetes Mellitus'],
      currentMedications: ['Metformin 500mg BID'],
    },
    {
      email: 'patient5@pulsehealth.io',
      firstName: 'Hannah',
      lastName: 'Kim',
      phone: '+1-206-555-0115',
      timezone: 'America/Los_Angeles',
      dateOfBirth: '1996-01-30',
      gender: 'female' as const,
      bloodGroup: 'O-' as const,
      allergies: [],
      chronicConditions: [],
      currentMedications: [],
    },
    {
      email: 'patient6@pulsehealth.io',
      firstName: 'Noah',
      lastName: 'Martinez',
      phone: '+1-512-555-0116',
      timezone: 'America/Chicago',
      dateOfBirth: '1988-09-12',
      gender: 'male' as const,
      bloodGroup: 'A-' as const,
      allergies: ['Peanuts'],
      chronicConditions: ['Exercise-Induced Asthma'],
      currentMedications: ['Albuterol HFA PRN'],
    },
    {
      email: 'patient7@pulsehealth.io',
      firstName: 'Zoe',
      lastName: 'Carter',
      phone: '+1-303-555-0117',
      timezone: 'America/Denver',
      dateOfBirth: '1993-12-05',
      gender: 'non-binary' as const,
      bloodGroup: 'B-' as const,
      allergies: [],
      chronicConditions: ['Hypothyroidism'],
      currentMedications: ['Levothyroxine 50mcg QD'],
    },
    {
      email: 'patient8@pulsehealth.io',
      firstName: 'Oliver',
      lastName: 'Wright',
      phone: '+44-20-7946-0118',
      timezone: 'Europe/London',
      dateOfBirth: '1974-04-27',
      gender: 'male' as const,
      bloodGroup: 'O+' as const,
      allergies: ['Codeine'],
      chronicConditions: ['Hyperlipidemia'],
      currentMedications: ['Rosuvastatin 10mg QHS'],
    },
    {
      email: 'patient9@pulsehealth.io',
      firstName: 'Nadia',
      lastName: 'Hassan',
      phone: '+1-646-555-0119',
      timezone: 'America/New_York',
      dateOfBirth: '1990-07-08',
      gender: 'female' as const,
      bloodGroup: 'A+' as const,
      allergies: [],
      chronicConditions: ['Iron Deficiency Anemia'],
      currentMedications: ['Ferrous Sulfate 325mg QD'],
    },
    {
      email: 'patient10@pulsehealth.io',
      firstName: 'Lucas',
      lastName: 'Bennett',
      phone: '+1-404-555-0120',
      timezone: 'America/New_York',
      dateOfBirth: '1982-02-17',
      gender: 'male' as const,
      bloodGroup: 'AB-' as const,
      allergies: ['Shellfish'],
      chronicConditions: ['GERD'],
      currentMedications: ['Omeprazole 20mg QD'],
    },
  ];

  const createdPatients: Array<{
    user: InstanceType<typeof User>;
    profile: InstanceType<typeof PatientProfile>;
  }> = [];

  for (const p of patientSeeds) {
    const user = await User.create({
      email: p.email,
      passwordHash: patientPasswordHash,
      firstName: p.firstName,
      lastName: p.lastName,
      role: 'patient',
      phone: p.phone,
      timezone: p.timezone,
      isActive: true,
    });

    const profile = await PatientProfile.create({
      userId: user._id,
      dateOfBirth: p.dateOfBirth,
      gender: p.gender,
      bloodGroup: p.bloodGroup,
      allergies: p.allergies,
      chronicConditions: p.chronicConditions,
      currentMedications: p.currentMedications,
      insuranceProvider: p.insuranceProvider,
      insurancePolicyNumber: p.insurancePolicyNumber,
      emergencyContact: p.emergencyContact,
      latestVitals: p.latestVitals,
    });

    createdPatients.push({ user, profile });
  }

  // 4. Seed Sample Appointments across completed, confirmed, pending, cancelled
  const drElena = createdDoctors[0];
  const drArjun = createdDoctors[1];
  const drMaya = createdDoctors[2];
  const drMarcus = createdDoctors[3];

  const pMayaLin = createdPatients[0];
  const pLiam = createdPatients[1];
  const pPriya = createdPatients[2];
  const pEthan = createdPatients[3];

  const buildTiming = (docProfile: typeof drElena.profile, dayOffset: number, timeSlot: string) => {
    const baseDate = getDatePartsInTimezone(new Date(), docProfile.timezone).dateStr;
    const date = addDaysToDateStr(baseDate, dayOffset);
    const [hh, mm] = timeSlot.split(':').map(Number);
    const endMin = hh * 60 + mm + (docProfile.slotDurationMinutes || 30);
    const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
    const scheduledStartUtc = zonedDateTimeToUtc(date, timeSlot, docProfile.timezone);
    const scheduledEndUtc = zonedDateTimeToUtc(date, endTime, docProfile.timezone);
    return { date, timeSlot, endTime, scheduledStartUtc, scheduledEndUtc };
  };

  // Completed appointment (-2 days) + Prescription + EHR records
  const completedTiming = buildTiming(drElena.profile, -2, '10:00');
  const completedAppt = await Appointment.create({
    appointmentCode: `APT-${completedTiming.date.replace(/-/g, '')}-SEED01`,
    patientId: pMayaLin.user._id,
    doctorId: drElena.profile._id,
    date: completedTiming.date,
    timeSlot: completedTiming.timeSlot,
    endTime: completedTiming.endTime,
    doctorTimezone: drElena.profile.timezone,
    patientTimezone: pMayaLin.user.timezone,
    scheduledStartUtc: completedTiming.scheduledStartUtc,
    scheduledEndUtc: completedTiming.scheduledEndUtc,
    visitType: 'video',
    status: 'completed',
    consultationFee: drElena.profile.consultationFee,
    paymentIntentId: 'pp_pi_seed_completed_01',
    paymentStatus: 'paid',
    paymentMethodType: 'upi_qr',
    transactionReference: 'PP-TXN-SEED-0001',
    meetingProvider: 'jitsi',
    meetingRemovedAt: completedTiming.scheduledEndUtc,
    intake: {
      chiefComplaint: 'Elevated morning blood pressure readings & mild exertional fatigue',
      symptoms: ['Elevated BP', 'Mild fatigue'],
      duration: '2 weeks',
      severity: 'moderate',
      additionalNotes: 'Home cuff averaging 134/86 mmHg.',
    },
    doctorNotes: 'Reviewed ambulatory BP log. Initiated low-dose ACE inhibitor and lipid panel.',
  });

  const normalizedMeds = [
    normalizeMedicationItem({
      drugName: 'Lisinopril',
      genericName: 'Lisinopril',
      strength: '10 mg',
      form: 'tablet',
      frequency: 'QD',
      durationDays: 30,
      route: 'oral',
      instructions: 'Take 1 tablet by mouth every morning with water. Monitor BP daily.',
    }),
    normalizeMedicationItem({
      drugName: 'Atorvastatin',
      genericName: 'Atorvastatin Calcium',
      strength: '20 mg',
      form: 'tablet',
      frequency: 'QHS',
      durationDays: 30,
      route: 'oral',
      instructions: 'Take 1 tablet by mouth once daily at bedtime.',
    }),
  ];

  const rxIssuedAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const rxNumber = `RX-${rxIssuedAt.toISOString().slice(0, 10).replace(/-/g, '')}-SEED01`;
  const rxVerificationHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        prescriptionNumber: rxNumber,
        appointmentId: completedAppt._id.toString(),
        patientId: pMayaLin.user._id.toString(),
        doctorId: drElena.profile._id.toString(),
        licenseNumber: drElena.profile.licenseNumber,
        diagnosis: 'Stage 1 Essential Hypertension',
        medications: normalizedMeds,
        issuedAt: rxIssuedAt.toISOString(),
      })
    )
    .digest('hex');

  const seededPrescription = await Prescription.create({
    prescriptionNumber: rxNumber,
    verificationHash: rxVerificationHash,
    appointmentId: completedAppt._id,
    patientId: pMayaLin.user._id,
    doctorId: drElena.profile._id,
    diagnosis: 'Stage 1 Essential Hypertension',
    icd10Code: 'I10',
    clinicalSummary:
      'Continue home blood pressure log twice daily. Low-sodium DASH dietary guidance provided; Penicillin & Sulfa allergies reviewed.',
    vitals: {
      bloodPressure: '128/82 mmHg',
      heartRateBpm: 72,
      temperatureC: 36.7,
      weightKg: 58.4,
      spo2Percent: 99,
      recordedAt: rxIssuedAt.toISOString(),
    },
    medications: normalizedMeds,
    labTestsRecommended: ['Comprehensive Metabolic Panel (CMP)', 'Fasting Lipid Panel'],
    followUpDate: addDaysToDateStr(completedTiming.date, 28),
    allergyAcknowledged: true,
    issuedAt: rxIssuedAt,
  });

  completedAppt.prescriptionId = seededPrescription._id;
  await completedAppt.save();

  await MedicalRecord.create([
    {
      patientId: pMayaLin.user._id,
      doctorId: drElena.profile._id,
      doctorName: 'Dr. Elena Vance',
      doctorSpecialty: 'Cardiology',
      appointmentId: completedAppt._id,
      recordType: 'consultation',
      title: 'Cardiology Telehealth Consultation',
      summary: 'Evaluated elevated home blood pressure readings and cardiovascular risk factors.',
      diagnosis: 'Stage 1 Essential Hypertension',
      vitals: seededPrescription.vitals,
      recordedAt: completedTiming.scheduledStartUtc,
    },
    {
      patientId: pMayaLin.user._id,
      doctorId: drElena.profile._id,
      doctorName: 'Dr. Elena Vance',
      doctorSpecialty: 'Cardiology',
      appointmentId: completedAppt._id,
      prescriptionId: seededPrescription._id,
      recordType: 'prescription',
      title: `Verified Rx ${rxNumber} — Stage 1 Essential Hypertension`,
      summary: 'Medications: Lisinopril 10 mg (QD × 30d); Atorvastatin 20 mg (QHS × 30d)',
      diagnosis: 'Stage 1 Essential Hypertension',
      vitals: seededPrescription.vitals,
      attachments: [
        {
          label: `Prescription ${rxNumber}.pdf`,
          url: `/api/prescriptions/${seededPrescription._id.toString()}/pdf`,
          mimeType: 'application/pdf',
        },
      ],
      recordedAt: rxIssuedAt,
    },
    {
      patientId: pMayaLin.user._id,
      doctorId: drElena.profile._id,
      doctorName: 'Dr. Elena Vance',
      doctorSpecialty: 'Cardiology',
      recordType: 'lab_report',
      title: 'Baseline ECG & Metabolic Screening',
      summary: 'Normal sinus rhythm (72 bpm), QTc 412 ms, no acute ST-T abnormalities.',
      recordedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    },
  ]);

  // Confirmed appointments (+1 day)
  const confirmedTiming1 = buildTiming(drArjun.profile, 1, '10:30');
  const confirmedTiming2 = buildTiming(drElena.profile, 1, '11:00');
  // Pending appointments (+2 days, +3 days)
  const pendingTiming1 = buildTiming(drMaya.profile, 2, '14:30');
  const pendingTiming2 = buildTiming(drMarcus.profile, 2, '09:30');
  const pendingTiming3 = buildTiming(drElena.profile, 3, '15:00');
  // Cancelled appointment (+1 day)
  const cancelledTiming = buildTiming(drElena.profile, 1, '16:00');
  // Recent completed bookings for Doctor Analytics (-1 day, -4 days)
  const histTiming1 = buildTiming(drElena.profile, -1, '11:30');
  const histTiming2 = buildTiming(drElena.profile, -4, '16:00');

  // Live active video consultation happening right now (+0 days, 30-min active window)
  const nowParts = getDatePartsInTimezone(new Date(), drElena.profile.timezone);
  const nowMinutes = nowParts.hour * 60 + nowParts.minute;
  const clampedStartMin = Math.min(22 * 60 + 30, Math.floor(nowMinutes / 30) * 30);
  const clampedEndMin = clampedStartMin + 30;
  const liveSlotTime = `${String(Math.floor(clampedStartMin / 60)).padStart(2, '0')}:${String(
    clampedStartMin % 60
  ).padStart(2, '0')}`;
  const liveEndTime = `${String(Math.floor(clampedEndMin / 60)).padStart(2, '0')}:${String(
    clampedEndMin % 60
  ).padStart(2, '0')}`;
  const liveStartUtc = new Date(Date.now() - 5 * 60 * 1000);
  const liveEndUtc = new Date(Date.now() + 25 * 60 * 1000);
  const liveApptCode = `APT-${nowParts.dateStr.replace(/-/g, '')}-LIVE01`;
  const confirmedAppt1Code = `APT-${confirmedTiming1.date.replace(/-/g, '')}-SEED02`;

  const moreAppointments = await Appointment.create([
    {
      appointmentCode: confirmedAppt1Code,
      patientId: pMayaLin.user._id,
      doctorId: drArjun.profile._id,
      ...confirmedTiming1,
      doctorTimezone: drArjun.profile.timezone,
      patientTimezone: pMayaLin.user.timezone,
      visitType: 'video',
      status: 'confirmed',
      consultationFee: drArjun.profile.consultationFee,
      paymentIntentId: 'pp_pi_seed_confirmed_02',
      paymentStatus: 'paid',
      paymentMethodType: 'card',
      transactionReference: 'PP-TXN-SEED-0002',
      ...buildVideoRoomFields({
        appointmentCode: confirmedAppt1Code,
        scheduledStartUtc: confirmedTiming1.scheduledStartUtc,
        scheduledEndUtc: confirmedTiming1.scheduledEndUtc,
      }),
      intake: {
        chiefComplaint: 'Occasional tension headaches after prolonged screen time',
        symptoms: ['Temporal headache', 'Eye strain'],
        duration: '10 days',
        severity: 'mild',
      },
      doctorNotes: 'Confirmed telehealth evaluation; bring headache diary.',
    },
    {
      appointmentCode: liveApptCode,
      patientId: pMayaLin.user._id,
      doctorId: drElena.profile._id,
      date: nowParts.dateStr,
      timeSlot: liveSlotTime,
      endTime: liveEndTime,
      doctorTimezone: drElena.profile.timezone,
      patientTimezone: pMayaLin.user.timezone,
      scheduledStartUtc: liveStartUtc,
      scheduledEndUtc: liveEndUtc,
      visitType: 'video',
      status: 'confirmed',
      consultationFee: drElena.profile.consultationFee,
      paymentIntentId: 'pp_pi_seed_live_03',
      paymentStatus: 'paid',
      paymentMethodType: 'upi_id',
      transactionReference: 'PP-TXN-SEED-0003',
      ...buildVideoRoomFields({
        appointmentCode: liveApptCode,
        scheduledStartUtc: liveStartUtc,
        scheduledEndUtc: liveEndUtc,
      }),
      intake: {
        chiefComplaint: 'Live post-medication BP stabilization video follow-up',
        symptoms: ['Home BP review'],
        duration: 'Current window',
        severity: 'mild',
      },
      doctorNotes: 'Video consultation room active for booked time window.',
    },
    {
      appointmentCode: `APT-${confirmedTiming2.date.replace(/-/g, '')}-SEED03`,
      patientId: pLiam.user._id,
      doctorId: drElena.profile._id,
      ...confirmedTiming2,
      doctorTimezone: drElena.profile.timezone,
      patientTimezone: pLiam.user.timezone,
      visitType: 'in-person',
      status: 'confirmed',
      consultationFee: drElena.profile.consultationFee,
      intake: {
        chiefComplaint: 'Annual cardiac wellness check & ECG review',
        symptoms: ['Preventive checkup'],
        duration: 'Routine',
        severity: 'mild',
      },
    },
    {
      appointmentCode: `APT-${pendingTiming1.date.replace(/-/g, '')}-SEED04`,
      patientId: pPriya.user._id,
      doctorId: drMaya.profile._id,
      ...pendingTiming1,
      doctorTimezone: drMaya.profile.timezone,
      patientTimezone: pPriya.user.timezone,
      visitType: 'video',
      status: 'pending',
      consultationFee: drMaya.profile.consultationFee,
      intake: {
        chiefComplaint: 'Recurring dry eczema patches on forearms',
        symptoms: ['Dry skin', 'Pruritus'],
        duration: '3 weeks',
        severity: 'moderate',
      },
    },
    {
      appointmentCode: `APT-${pendingTiming2.date.replace(/-/g, '')}-SEED05`,
      patientId: pEthan.user._id,
      doctorId: drMarcus.profile._id,
      ...pendingTiming2,
      doctorTimezone: drMarcus.profile.timezone,
      patientTimezone: pEthan.user.timezone,
      visitType: 'in-person',
      status: 'pending',
      consultationFee: drMarcus.profile.consultationFee,
      intake: {
        chiefComplaint: 'Quarterly HbA1c and diabetes medication review',
        symptoms: ['Routine glucose follow-up'],
        duration: '3 months',
        severity: 'mild',
      },
    },
    {
      appointmentCode: `APT-${pendingTiming3.date.replace(/-/g, '')}-SEED06`,
      patientId: pMayaLin.user._id,
      doctorId: drElena.profile._id,
      ...pendingTiming3,
      doctorTimezone: drElena.profile.timezone,
      patientTimezone: pMayaLin.user.timezone,
      visitType: 'video',
      status: 'pending',
      consultationFee: drElena.profile.consultationFee,
      intake: {
        chiefComplaint: 'Follow-up blood pressure review after starting Lisinopril',
        symptoms: ['BP monitoring'],
        duration: '1 week',
        severity: 'mild',
      },
    },
    {
      appointmentCode: `APT-${cancelledTiming.date.replace(/-/g, '')}-SEED07`,
      patientId: pLiam.user._id,
      doctorId: drElena.profile._id,
      ...cancelledTiming,
      doctorTimezone: drElena.profile.timezone,
      patientTimezone: pLiam.user.timezone,
      visitType: 'video',
      status: 'cancelled',
      consultationFee: drElena.profile.consultationFee,
      intake: {
        chiefComplaint: 'Initial cardiology consultation',
        symptoms: ['Palpitations'],
        duration: '3 days',
        severity: 'moderate',
      },
      cancellationReason: 'Patient rescheduled to morning in-person slot.',
      cancelledBy: 'patient',
    },
    {
      appointmentCode: `APT-${histTiming1.date.replace(/-/g, '')}-SEED08`,
      patientId: pPriya.user._id,
      doctorId: drElena.profile._id,
      ...histTiming1,
      doctorTimezone: drElena.profile.timezone,
      patientTimezone: pPriya.user.timezone,
      visitType: 'in-person',
      status: 'completed',
      consultationFee: drElena.profile.consultationFee,
      paymentIntentId: 'pp_pi_seed_hist_04',
      paymentStatus: 'paid',
      paymentMethodType: 'netbanking',
      transactionReference: 'PP-TXN-SEED-0004',
      intake: {
        chiefComplaint: 'Post-exertional dizziness & orthostatic blood pressure check',
        symptoms: ['Mild dizziness'],
        duration: '5 days',
        severity: 'mild',
      },
      doctorNotes: 'Normal ECG; hydration and electrolyte optimization advised.',
    },
    {
      appointmentCode: `APT-${histTiming2.date.replace(/-/g, '')}-SEED09`,
      patientId: pLiam.user._id,
      doctorId: drElena.profile._id,
      ...histTiming2,
      doctorTimezone: drElena.profile.timezone,
      patientTimezone: pLiam.user.timezone,
      visitType: 'video',
      status: 'completed',
      consultationFee: drElena.profile.consultationFee,
      paymentIntentId: 'pp_pi_seed_hist_05',
      paymentStatus: 'paid',
      paymentMethodType: 'wallet',
      transactionReference: 'PP-TXN-SEED-0005',
      meetingProvider: 'jitsi',
      meetingRemovedAt: histTiming2.scheduledEndUtc,
      intake: {
        chiefComplaint: 'Annual lipid profile & antihypertensive titration video consult',
        symptoms: ['Preventive lipid follow-up'],
        duration: 'Routine',
        severity: 'mild',
      },
      doctorNotes: 'Continued current regimen; lipid panel stable.',
    },
  ]);

  // Seed PaymentIntents matching seeded paid & refunded consultations
  await PaymentIntent.create([
    {
      intentId: 'pp_pi_seed_completed_01',
      clientSecret: 'pp_secret_seed_completed_01',
      patientId: pMayaLin.user._id,
      doctorId: drElena.profile._id,
      appointmentId: completedAppt._id,
      amount: drElena.profile.consultationFee,
      currency: 'INR',
      status: 'succeeded',
      paymentMethodType: 'upi_qr',
      paymentMethodDetails: {
        qrReference: 'PQRSEED001',
        upiHandle: 'pulsehealth@pulsepay',
      },
      transactionReference: 'PP-TXN-SEED-0001',
      receiptNumber: 'PP-RCPT-SEED-0001',
      paidAt: completedTiming.scheduledStartUtc,
      webhookEvents: [
        {
          eventId: 'pp_evt_seed_01',
          type: 'payment_intent.succeeded',
          signature: crypto.createHash('sha256').update('seed_01').digest('hex'),
          createdAt: completedTiming.scheduledStartUtc.toISOString(),
        },
      ],
    },
    {
      intentId: 'pp_pi_seed_confirmed_02',
      clientSecret: 'pp_secret_seed_confirmed_02',
      patientId: pMayaLin.user._id,
      doctorId: drArjun.profile._id,
      appointmentId: moreAppointments[0]._id,
      amount: drArjun.profile.consultationFee,
      currency: 'INR',
      status: 'succeeded',
      paymentMethodType: 'card',
      paymentMethodDetails: {
        brand: 'Visa',
        last4: '4242',
        expMonth: '12',
        expYear: '2029',
        cardholderName: 'Maya Lin',
      },
      transactionReference: 'PP-TXN-SEED-0002',
      receiptNumber: 'PP-RCPT-SEED-0002',
      paidAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
      webhookEvents: [
        {
          eventId: 'pp_evt_seed_02',
          type: 'payment_intent.succeeded',
          signature: crypto.createHash('sha256').update('seed_02').digest('hex'),
          createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
        },
      ],
    },
    {
      intentId: 'pp_pi_seed_live_03',
      clientSecret: 'pp_secret_seed_live_03',
      patientId: pMayaLin.user._id,
      doctorId: drElena.profile._id,
      appointmentId: moreAppointments[1]._id,
      amount: drElena.profile.consultationFee,
      currency: 'INR',
      status: 'succeeded',
      paymentMethodType: 'upi_id',
      paymentMethodDetails: {
        vpa: 'mayalin@okhdfcbank',
      },
      transactionReference: 'PP-TXN-SEED-0003',
      receiptNumber: 'PP-RCPT-SEED-0003',
      paidAt: new Date(Date.now() - 20 * 60 * 1000),
      webhookEvents: [
        {
          eventId: 'pp_evt_seed_03',
          type: 'payment_intent.succeeded',
          signature: crypto.createHash('sha256').update('seed_03').digest('hex'),
          createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
        },
      ],
    },
    {
      intentId: 'pp_pi_seed_hist_04',
      clientSecret: 'pp_secret_seed_hist_04',
      patientId: pPriya.user._id,
      doctorId: drElena.profile._id,
      appointmentId: moreAppointments[7]._id,
      amount: drElena.profile.consultationFee,
      currency: 'INR',
      status: 'succeeded',
      paymentMethodType: 'netbanking',
      paymentMethodDetails: {
        bankCode: 'HDFC',
        bankName: 'HDFC Bank NetBanking',
      },
      transactionReference: 'PP-TXN-SEED-0004',
      receiptNumber: 'PP-RCPT-SEED-0004',
      paidAt: histTiming1.scheduledStartUtc,
      webhookEvents: [
        {
          eventId: 'pp_evt_seed_04',
          type: 'payment_intent.succeeded',
          signature: crypto.createHash('sha256').update('seed_04').digest('hex'),
          createdAt: histTiming1.scheduledStartUtc.toISOString(),
        },
      ],
    },
    {
      intentId: 'pp_pi_seed_hist_05',
      clientSecret: 'pp_secret_seed_hist_05',
      patientId: pLiam.user._id,
      doctorId: drElena.profile._id,
      appointmentId: moreAppointments[8]._id,
      amount: drElena.profile.consultationFee,
      currency: 'INR',
      status: 'succeeded',
      paymentMethodType: 'wallet',
      paymentMethodDetails: {
        walletProvider: 'PhonePe Wallet',
      },
      transactionReference: 'PP-TXN-SEED-0005',
      receiptNumber: 'PP-RCPT-SEED-0005',
      paidAt: histTiming2.scheduledStartUtc,
      webhookEvents: [
        {
          eventId: 'pp_evt_seed_05',
          type: 'payment_intent.succeeded',
          signature: crypto.createHash('sha256').update('seed_05').digest('hex'),
          createdAt: histTiming2.scheduledStartUtc.toISOString(),
        },
      ],
    },
  ]);

  // 5. Seed Audit Logs
  await AuditLog.create([
    {
      actorId: adminUser._id,
      actorRole: 'admin',
      actorEmail: adminUser.email,
      action: 'admin.doctor_verified',
      resourceType: 'DoctorProfile',
      resourceId: drElena.profile._id.toString(),
      outcome: 'success',
      ipAddress: '127.0.0.1',
      metadata: { licenseNumber: drElena.profile.licenseNumber },
    },
    {
      actorId: pMayaLin.user._id,
      actorRole: 'patient',
      actorEmail: pMayaLin.user.email,
      action: 'appointment.booked',
      resourceType: 'Appointment',
      resourceId: completedAppt._id.toString(),
      outcome: 'success',
      ipAddress: '127.0.0.1',
      metadata: { appointmentCode: completedAppt.appointmentCode },
    },
    {
      actorId: drElena.user._id,
      actorRole: 'doctor',
      actorEmail: drElena.user.email,
      action: 'prescription.issued',
      resourceType: 'Prescription',
      resourceId: seededPrescription._id.toString(),
      outcome: 'success',
      ipAddress: '127.0.0.1',
      metadata: { prescriptionNumber: seededPrescription.prescriptionNumber },
    },
    {
      actorId: drArjun.user._id,
      actorRole: 'doctor',
      actorEmail: drArjun.user.email,
      action: 'appointment.approved',
      resourceType: 'Appointment',
      resourceId: moreAppointments[0]._id.toString(),
      outcome: 'success',
      ipAddress: '127.0.0.1',
    },
    {
      actorRole: 'anonymous',
      actorEmail: 'unknown.visitor@example.com',
      action: 'auth.login_failed',
      resourceType: 'User',
      outcome: 'failure',
      ipAddress: '192.0.2.15',
      metadata: { reason: 'invalid_credentials' },
    },
  ]);

  await cacheManager.delByPrefix('doctors:');
  await cacheManager.delByPrefix('schedule:');

  console.info(
    `[Seed] Complete! Seeded 1 admin, ${createdDoctors.length} doctors (9 verified, 1 pending, INR pricing), ${createdPatients.length} patients, ${moreAppointments.length + 1} appointments, 5 PulsePay transactions, 1 verified prescription, and audit logs.`
  );
}

async function runCliSeed(): Promise<void> {
  await connectDatabase();
  await cacheManager.initialize();
  await populatePulseHealthData({ reset: true });
  await cacheManager.shutdown();
  await disconnectDatabase();
  console.info('[Seed] Database connection closed cleanly.');
  if (mongoose.connection.readyState !== 0) {
    process.exit(0);
  }
}

const directEntryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === directEntryUrl) {
  runCliSeed().catch(async (err) => {
    console.error('[Seed] Failed:', err);
    await cacheManager.shutdown().catch(() => undefined);
    await disconnectDatabase().catch(() => undefined);
    process.exit(1);
  });
}
