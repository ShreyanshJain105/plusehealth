import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { cacheManager } from '../src/config/redis.js';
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
} from '../src/models/index.js';
import { hashPassword } from '../src/services/auth.service.js';
import { addDaysToDateStr, getDatePartsInTimezone } from '../src/services/scheduling.service.js';
import { sweepExpiredMeetingLinks } from '../src/services/video.service.js';

const TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017/pulsehealth_test';

function extractCookieValue(setCookieHeaders: string[] | string | undefined, name: string): string | null {
  if (!setCookieHeaders) return null;
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  for (const header of list) {
    if (header.startsWith(`${name}=`)) {
      const semiIdx = header.indexOf(';');
      return semiIdx === -1 ? header.slice(name.length + 1) : header.slice(name.length + 1, semiIdx);
    }
  }
  return null;
}

describe('PulseHealth API Integration Suite', () => {
  let app: Express;
  const adminEmail = 'admin@test.pulsehealth.io';
  let doctorUserId = '';
  let doctorProfileId = '';
  let pendingDoctorProfileId = '';
  let futureSlotDate = '';

  const doctorTimezone = 'America/New_York';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await connectDatabase(TEST_MONGODB_URI);
    await mongoose.connection.dropDatabase();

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

    await cacheManager.initialize();
    app = createApp();

    const [adminHash, doctorHash] = await Promise.all([
      hashPassword('Admin@1234'),
      hashPassword('Doctor@1234'),
    ]);

    await User.create({
      email: adminEmail,
      passwordHash: adminHash,
      firstName: 'System',
      lastName: 'Admin',
      role: 'admin',
      timezone: 'UTC',
      isActive: true,
    });

    const verifiedDocUser = await User.create({
      email: 'dr.vance@test.pulsehealth.io',
      passwordHash: doctorHash,
      firstName: 'Elena',
      lastName: 'Vance',
      role: 'doctor',
      timezone: doctorTimezone,
      isActive: true,
    });
    doctorUserId = verifiedDocUser._id.toString();

    const sevenDayShifts = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '09:00',
      endTime: '17:00',
      breakStart: '13:00',
      breakEnd: '14:00',
      isAvailable: true,
    }));

    const verifiedDocProfile = await DoctorProfile.create({
      userId: verifiedDocUser._id,
      specialty: 'Cardiology',
      subSpecialties: ['Preventive Cardiology'],
      licenseNumber: 'TEST-NY-1001',
      qualifications: ['MD', 'FACC'],
      yearsOfExperience: 12,
      consultationFee: 1499,
      currency: 'INR',
      bio: 'Board-certified cardiologist.',
      languages: ['English'],
      clinicAddress: '450 Lexington Ave, New York, NY',
      timezone: doctorTimezone,
      slotDurationMinutes: 30,
      bufferMinutes: 0,
      rating: 4.9,
      reviewCount: 95,
      verificationStatus: 'verified',
      verifiedAt: new Date(),
      workingShifts: sevenDayShifts,
      blockedDates: [],
    });
    doctorProfileId = verifiedDocProfile._id.toString();

    const pendingDocUser = await User.create({
      email: 'dr.pending@test.pulsehealth.io',
      passwordHash: doctorHash,
      firstName: 'Sofia',
      lastName: 'Alvarez',
      role: 'doctor',
      timezone: 'America/Los_Angeles',
      isActive: true,
    });

    const pendingDocProfile = await DoctorProfile.create({
      userId: pendingDocUser._id,
      specialty: 'Pediatrics',
      licenseNumber: 'TEST-CA-2002',
      qualifications: ['MD'],
      yearsOfExperience: 6,
      consultationFee: 1099,
      currency: 'INR',
      clinicAddress: '10880 Wilshire Blvd, Los Angeles, CA',
      timezone: 'America/Los_Angeles',
      verificationStatus: 'pending',
      workingShifts: sevenDayShifts,
      blockedDates: [],
    });
    pendingDoctorProfileId = pendingDocProfile._id.toString();

    const todayInClinic = getDatePartsInTimezone(new Date(), doctorTimezone).dateStr;
    futureSlotDate = addDaysToDateStr(todayInClinic, 2);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await cacheManager.shutdown();
    await disconnectDatabase();
  });

  describe('Health & Directory', () => {
    it('GET /healthz returns database and cache diagnostics', async () => {
      const res = await request(app).get('/healthz');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ok');
      expect(res.body.data.database.connected).toBe(true);
      expect(['redis', 'memory']).toContain(res.body.data.cache.mode);
    });

    it('GET /api/doctors returns verified doctors with metadata and GET /api/doctors/:id returns details', async () => {
      const res = await request(app).get('/api/doctors');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].id).toBe(doctorProfileId);
      expect(res.body.data[0].nextAvailableSlot).toBeTruthy();
      expect(res.body.meta.specialties).toEqual(['Cardiology']);
      expect(res.body.meta.total).toBe(1);

      const singleRes = await request(app).get(`/api/doctors/${doctorProfileId}`);
      expect(singleRes.status).toBe(200);
      expect(singleRes.body.data.id).toBe(doctorProfileId);
      expect(singleRes.body.data.specialty).toBe('Cardiology');
    });
  });

  describe('Authentication, HttpOnly Cookies, Refresh Rotation & Reuse Detection', () => {
    it('supports signup, login with HttpOnly cookies, /auth/me, and refresh token reuse detection', async () => {
      const signupRes = await request(app)
        .post('/api/auth/signup')
        .send({
          email: 'maya.lin@test.pulsehealth.io',
          password: 'Patient@1234',
          firstName: 'Maya',
          lastName: 'Lin',
          role: 'patient',
          timezone: 'America/New_York',
          patientDetails: {
            dateOfBirth: '1991-06-14',
            gender: 'female',
            bloodGroup: 'A+',
            allergies: ['Penicillin'],
          },
        });

      expect(signupRes.status).toBe(201);
      expect(signupRes.body.success).toBe(true);
      expect(signupRes.body.data.user.email).toBe('maya.lin@test.pulsehealth.io');
      expect(signupRes.body.data.patientProfile.allergies).toEqual(['Penicillin']);

      const setCookies = signupRes.headers['set-cookie'] as unknown as string[];
      expect(Array.isArray(setCookies)).toBe(true);
      expect(setCookies.some((c) => c.startsWith('accessToken=') && c.includes('HttpOnly'))).toBe(true);
      expect(setCookies.some((c) => c.startsWith('refreshToken=') && c.includes('HttpOnly'))).toBe(true);

      const loginAgent = request.agent(app);
      const loginRes = await loginAgent
        .post('/api/auth/login')
        .send({ email: 'maya.lin@test.pulsehealth.io', password: 'Patient@1234' });

      expect(loginRes.status).toBe(200);
      const refreshTokenC1 = extractCookieValue(loginRes.headers['set-cookie'], 'refreshToken');
      expect(refreshTokenC1).toBeTruthy();

      const meRes = await loginAgent.get('/api/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.email).toBe('maya.lin@test.pulsehealth.io');

      // Rotate C1 -> C2
      const rotateRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshTokenC1}`]);

      expect(rotateRes.status).toBe(200);
      const refreshTokenC2 = extractCookieValue(rotateRes.headers['set-cookie'], 'refreshToken');
      expect(refreshTokenC2).toBeTruthy();
      expect(refreshTokenC2).not.toBe(refreshTokenC1);

      // Replay old C1 -> must fail with 401 & revoke entire family
      const reuseRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshTokenC1}`]);

      expect(reuseRes.status).toBe(401);
      expect(reuseRes.body.success).toBe(false);
      expect(reuseRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

      // C2 from the compromised family must now also be rejected
      const revokedFamilyRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshTokenC2}`]);

      expect(revokedFamilyRes.status).toBe(401);
      expect(revokedFamilyRes.body.success).toBe(false);
    });

    it('rejects malformed input with 400 VALIDATION_ERROR and strips NoSQL operators', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: { $gt: '' },
          password: 'Patient@1234',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('RBAC Guards', () => {
    it('blocks unauthenticated requests and prevents patients from accessing admin or doctor actions', async () => {
      const anonRes = await request(app).get('/api/appointments');
      expect(anonRes.status).toBe(401);

      const patientAgent = request.agent(app);
      await patientAgent
        .post('/api/auth/login')
        .send({ email: 'maya.lin@test.pulsehealth.io', password: 'Patient@1234' });

      const adminMetricsRes = await patientAgent.get('/api/admin/metrics');
      expect(adminMetricsRes.status).toBe(403);
      expect(adminMetricsRes.body.error.code).toBe('FORBIDDEN');

      const docScheduleRes = await patientAgent
        .put('/api/doctors/me/schedule')
        .send({ slotDurationMinutes: 20 });
      expect(docScheduleRes.status).toBe(403);

      const approveRes = await patientAgent
        .patch(`/api/appointments/${new mongoose.Types.ObjectId().toString()}/approve`)
        .send({});
      expect(approveRes.status).toBe(403);

      const rxRes = await patientAgent
        .post('/api/prescriptions')
        .send({
          appointmentId: new mongoose.Types.ObjectId().toString(),
          diagnosis: 'Test',
          medications: [
            { drugName: 'Aspirin', strength: '81mg', frequency: 'QD', durationDays: 7 },
          ],
        });
      expect(rxRes.status).toBe(403);
    });
  });

  describe('Zero Race-Condition Concurrency Booking Test', () => {
    it('allows exactly 1 booking (201) and rejects 9 concurrent bookings (409) for the same slot', async () => {
      const patient1Agent = request.agent(app);
      const patient2Agent = request.agent(app);

      await patient1Agent
        .post('/api/auth/login')
        .send({ email: 'maya.lin@test.pulsehealth.io', password: 'Patient@1234' });

      await patient2Agent.post('/api/auth/signup').send({
        email: 'liam.concurrent@test.pulsehealth.io',
        password: 'Patient@1234',
        firstName: 'Liam',
        lastName: 'OConnor',
        role: 'patient',
        timezone: 'America/New_York',
      });

      const targetTimeSlot = '10:00';
      const buildPayload = (label: string) => ({
        doctorId: doctorProfileId,
        date: futureSlotDate,
        timeSlot: targetTimeSlot,
        patientTimezone: 'America/New_York',
        visitType: 'video' as const,
        intake: {
          chiefComplaint: `Concurrent stress booking ${label}`,
          symptoms: ['Chest tightness'],
          severity: 'moderate' as const,
        },
      });

      const requests = Array.from({ length: 10 }, (_, index) => {
        const agent = index % 2 === 0 ? patient1Agent : patient2Agent;
        return agent.post('/api/appointments').send(buildPayload(`req-${index}`));
      });

      const responses = await Promise.all(requests);
      const statuses = responses.map((r) => r.status);
      const createdCount = statuses.filter((s) => s === 201).length;
      const conflictCount = statuses.filter((s) => s === 409).length;

      expect(createdCount).toBe(1);
      expect(conflictCount).toBe(9);

      const activeInDb = await Appointment.countDocuments({
        doctorId: doctorProfileId,
        date: futureSlotDate,
        timeSlot: targetTimeSlot,
        status: { $in: ['held', 'pending', 'confirmed', 'completed'] },
      });
      expect(activeInDb).toBe(1);
    });
  });

  describe('Full Clinical E2E Flow & Admin Command Center', () => {
    it('completes booking -> slot state -> doctor approval -> allergy guard -> Rx issuance -> PDF stream -> EHR records -> Admin verify', async () => {
      const patientAgent = request.agent(app);
      const loginPatientRes = await patientAgent
        .post('/api/auth/login')
        .send({ email: 'maya.lin@test.pulsehealth.io', password: 'Patient@1234' });
      const patientUserId = loginPatientRes.body.data.user.id as string;

      // 1. Book a fresh slot (11:00 on futureSlotDate)
      const bookRes = await patientAgent.post('/api/appointments').send({
        doctorId: doctorProfileId,
        date: futureSlotDate,
        timeSlot: '11:00',
        patientTimezone: 'America/New_York',
        visitType: 'video',
        intake: {
          chiefComplaint: 'Persistent elevated blood pressure readings',
          symptoms: ['Elevated BP', 'Headache'],
          duration: '1 week',
          severity: 'moderate',
        },
      });

      expect(bookRes.status).toBe(201);
      const appointmentId = bookRes.body.data.id as string;
      expect(bookRes.body.data.status).toBe('pending');

      // 2. Verify slot appears as 'booked' in GET /api/doctors/:id/slots
      const slotsRes = await request(app)
        .get(`/api/doctors/${doctorProfileId}/slots`)
        .query({ date: futureSlotDate });
      expect(slotsRes.status).toBe(200);
      const slot1100 = (slotsRes.body.data.slots as Array<{ timeSlot: string; status: string }>).find(
        (s) => s.timeSlot === '11:00'
      );
      expect(slot1100?.status).toBe('booked');

      // 3. Doctor logs in and approves appointment
      const doctorAgent = request.agent(app);
      const docLoginRes = await doctorAgent
        .post('/api/auth/login')
        .send({ email: 'dr.vance@test.pulsehealth.io', password: 'Doctor@1234' });
      expect(docLoginRes.status).toBe(200);
      expect(docLoginRes.body.data.user.id).toBe(doctorUserId);

      const docListApptsRes = await doctorAgent.get('/api/appointments');
      expect(docListApptsRes.status).toBe(200);
      expect(
        (docListApptsRes.body.data as Array<{ id: string }>).some((a) => a.id === appointmentId)
      ).toBe(true);

      const singleApptRes = await doctorAgent.get(`/api/appointments/${appointmentId}`);
      expect(singleApptRes.status).toBe(200);
      expect(singleApptRes.body.data.id).toBe(appointmentId);

      const approveRes = await doctorAgent
        .patch(`/api/appointments/${appointmentId}/approve`)
        .send({ doctorNotes: 'Reviewed intake; ready for telehealth consult.' });
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.data.status).toBe('confirmed');

      // 4. Doctor attempts prescription WITHOUT allergy acknowledgement -> must fail 400
      const rxPayloadBase = {
        appointmentId,
        diagnosis: 'Essential Hypertension',
        icd10Code: 'I10',
        clinicalSummary: 'Start ACE inhibitor therapy and monitor home BP.',
        vitals: {
          bloodPressure: '138/88 mmHg',
          heartRateBpm: 76,
          temperatureC: 36.8,
          spo2Percent: 99,
        },
        medications: [
          {
            drugName: 'Lisinopril',
            genericName: 'Lisinopril',
            strength: '10 mg',
            form: 'tablet',
            frequency: 'QD',
            durationDays: 30,
            route: 'oral',
            instructions: 'Take 1 tablet daily in the morning.',
          },
        ],
        labTestsRecommended: ['Comprehensive Metabolic Panel'],
      };

      const allergyBlockedRes = await doctorAgent.post('/api/prescriptions').send({
        ...rxPayloadBase,
        allergyAcknowledged: false,
      });
      expect(allergyBlockedRes.status).toBe(400);
      expect(allergyBlockedRes.body.error.code).toBe('ALLERGY_ACKNOWLEDGEMENT_REQUIRED');

      // 5. Doctor acknowledges allergies and issues prescription -> 201
      const rxCreatedRes = await doctorAgent.post('/api/prescriptions').send({
        ...rxPayloadBase,
        allergyAcknowledged: true,
      });
      expect(rxCreatedRes.status).toBe(201);
      const prescriptionId = rxCreatedRes.body.data.id as string;
      expect(rxCreatedRes.body.data.medications[0].totalQuantity).toBe(30);
      expect(rxCreatedRes.body.data.verificationHash).toBeTruthy();

      const rxListRes = await patientAgent.get('/api/prescriptions');
      expect(rxListRes.status).toBe(200);
      expect(
        (rxListRes.body.data as Array<{ id: string }>).some((rx) => rx.id === prescriptionId)
      ).toBe(true);

      const rxDetailRes = await patientAgent.get(`/api/prescriptions/${prescriptionId}`);
      expect(rxDetailRes.status).toBe(200);
      expect(rxDetailRes.body.data.id).toBe(prescriptionId);

      // 6. Verify vector PDF download returns 200, application/pdf, and starts with %PDF-
      const pdfRes = await patientAgent
        .get(`/api/prescriptions/${prescriptionId}/pdf`)
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });

      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers['content-type']).toContain('application/pdf');
      const pdfBuffer = pdfRes.body as Buffer;
      expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
      expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');

      // 7. Verify patient EHR records endpoint contains prescription record and prescription DTO
      const recordsRes = await patientAgent.get(`/api/patients/${patientUserId}/records`);
      expect(recordsRes.status).toBe(200);
      expect(recordsRes.body.data.profile.allergies).toEqual(['Penicillin']);
      expect(
        (recordsRes.body.data.prescriptions as Array<{ id: string }>).some(
          (rx) => rx.id === prescriptionId
        )
      ).toBe(true);
      expect(
        (recordsRes.body.data.records as Array<{ recordType: string; prescriptionId?: string }>).some(
          (rec) => rec.recordType === 'prescription' && rec.prescriptionId === prescriptionId
        )
      ).toBe(true);

      // 8. Admin Command Center: metrics, pending doctors, verification, and audit logs
      const adminAgent = request.agent(app);
      const adminLoginRes = await adminAgent
        .post('/api/auth/login')
        .send({ email: adminEmail, password: 'Admin@1234' });
      expect(adminLoginRes.status).toBe(200);

      const metricsRes = await adminAgent.get('/api/admin/metrics');
      expect(metricsRes.status).toBe(200);
      expect(metricsRes.body.data.verifiedDoctors).toBe(1);
      expect(metricsRes.body.data.pendingDoctors).toBe(1);
      expect(metricsRes.body.data.totalPrescriptions).toBeGreaterThanOrEqual(1);

      const pendingDocsRes = await adminAgent.get('/api/admin/doctors').query({ status: 'pending' });
      expect(pendingDocsRes.status).toBe(200);
      expect(pendingDocsRes.body.data).toHaveLength(1);
      expect(pendingDocsRes.body.data[0].id).toBe(pendingDoctorProfileId);

      const verifyRes = await adminAgent
        .patch(`/api/admin/doctors/${pendingDoctorProfileId}/verify`)
        .send({ status: 'verified', notes: 'Primary license verified.' });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.verificationStatus).toBe('verified');

      const auditRes = await adminAgent.get('/api/admin/audit-logs').query({ limit: 20 });
      expect(auditRes.status).toBe(200);
      expect(auditRes.body.data.length).toBeGreaterThan(0);
      expect(
        (auditRes.body.data as Array<{ action: string }>).some(
          (entry) => entry.action === 'prescription.issued'
        )
      ).toBe(true);
    });

    it('supports slot hold -> confirm -> reschedule -> cancel, profile updates, and password reset', async () => {
      const patientAgent = request.agent(app);
      await patientAgent
        .post('/api/auth/login')
        .send({ email: 'maya.lin@test.pulsehealth.io', password: 'Patient@1234' });

      // Hold 14:00 slot
      const holdRes = await patientAgent.post('/api/appointments/hold').send({
        doctorId: doctorProfileId,
        date: futureSlotDate,
        timeSlot: '14:00',
        patientTimezone: 'America/New_York',
        visitType: 'in-person',
      });
      expect(holdRes.status).toBe(201);
      expect(holdRes.body.data.status).toBe('held');
      const holdId = holdRes.body.data.id as string;

      // Confirm slots API marks 14:00 as heldByCurrentUser for this patient
      const slotsHeldRes = await patientAgent
        .get(`/api/doctors/${doctorProfileId}/slots`)
        .query({ date: futureSlotDate });
      const slot1400 = (
        slotsHeldRes.body.data.slots as Array<{
          timeSlot: string;
          status: string;
          heldByCurrentUser?: boolean;
        }>
      ).find((s) => s.timeSlot === '14:00');
      expect(slot1400?.status).toBe('held');
      expect(slot1400?.heldByCurrentUser).toBe(true);

      // Promote hold -> pending appointment
      const confirmRes = await patientAgent.post('/api/appointments').send({
        doctorId: doctorProfileId,
        date: futureSlotDate,
        timeSlot: '14:00',
        patientTimezone: 'America/New_York',
        visitType: 'in-person',
        holdAppointmentId: holdId,
        intake: {
          chiefComplaint: 'Follow-up heart rate check',
          symptoms: ['Palpitations'],
          severity: 'mild',
        },
      });
      expect(confirmRes.status).toBe(201);
      expect(confirmRes.body.data.id).toBe(holdId);
      expect(confirmRes.body.data.status).toBe('pending');

      // Reschedule 14:00 -> 14:30
      const reschedRes = await patientAgent
        .patch(`/api/appointments/${holdId}/reschedule`)
        .send({ newDate: futureSlotDate, newTimeSlot: '14:30' });
      expect(reschedRes.status).toBe(200);
      expect(reschedRes.body.data.timeSlot).toBe('14:30');
      const newAppointmentId = reschedRes.body.data.id as string;

      // Cancel rescheduled appointment and verify 14:30 becomes bookable again
      const cancelRes = await patientAgent
        .patch(`/api/appointments/${newAppointmentId}/cancel`)
        .send({ reason: 'Schedule conflict' });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.status).toBe('cancelled');

      const slotsAfterCancel = await request(app)
        .get(`/api/doctors/${doctorProfileId}/slots`)
        .query({ date: futureSlotDate });
      const slot1430 = (
        slotsAfterCancel.body.data.slots as Array<{ timeSlot: string; status: string }>
      ).find((s) => s.timeSlot === '14:30');
      expect(['available', 'fast-filling']).toContain(slot1430?.status);

      // Patient profile read & update
      const patMeRes = await patientAgent.get('/api/patients/me');
      expect(patMeRes.status).toBe(200);
      const patPutRes = await patientAgent
        .put('/api/patients/me')
        .send({ insuranceProvider: 'Aetna PPO' });
      expect(patPutRes.status).toBe(200);
      expect(patPutRes.body.data.insuranceProvider).toBe('Aetna PPO');

      // Doctor profile & schedule update
      const doctorAgent = request.agent(app);
      await doctorAgent
        .post('/api/auth/login')
        .send({ email: 'dr.vance@test.pulsehealth.io', password: 'Doctor@1234' });
      const docPatchRes = await doctorAgent
        .patch('/api/doctors/me/profile')
        .send({ consultationFee: 195 });
      expect(docPatchRes.status).toBe(200);
      expect(docPatchRes.body.data.consultationFee).toBe(195);

      // Complete an appointment explicitly via PATCH /:id/complete
      const completeTargetRes = await patientAgent.post('/api/appointments').send({
        doctorId: doctorProfileId,
        date: futureSlotDate,
        timeSlot: '15:00',
        patientTimezone: 'America/New_York',
        visitType: 'video',
        intake: {
          chiefComplaint: 'Quick vitals check',
          symptoms: ['Fatigue'],
          severity: 'mild',
        },
      });
      expect(completeTargetRes.status).toBe(201);
      const completeTargetId = completeTargetRes.body.data.id as string;
      const completeRes = await doctorAgent
        .patch(`/api/appointments/${completeTargetId}/complete`)
        .send({ doctorNotes: 'Vitals stable, no Rx needed.' });
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.data.status).toBe('completed');

      const docSchedRes = await doctorAgent
        .put('/api/doctors/me/schedule')
        .send({ bufferMinutes: 5 });
      expect(docSchedRes.status).toBe(200);
      expect(docSchedRes.body.data.bufferMinutes).toBe(5);

      const docSearchRes = await request(app)
        .get('/api/doctors')
        .query({ search: 'Vance', specialty: 'Cardiology', minFee: '190', sortBy: 'fee_desc' });
      expect(docSearchRes.status).toBe(200);
      expect(docSearchRes.body.data.length).toBe(1);
      expect(docSearchRes.body.data[0].id).toBe(doctorProfileId);

      // Forgot & reset password + logout
      const forgotRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'maya.lin@test.pulsehealth.io' });
      expect(forgotRes.status).toBe(200);
      const resetToken = forgotRes.body.data.resetTokenPreview as string;
      expect(resetToken).toBeTruthy();

      const resetRes = await request(app)
        .post('/api/auth/reset-password')
        .send({ token: resetToken, newPassword: 'NewPatient@1234' });
      expect(resetRes.status).toBe(200);
      expect(resetRes.body.data.reset).toBe(true);

      const reloginRes = await patientAgent
        .post('/api/auth/login')
        .send({ email: 'maya.lin@test.pulsehealth.io', password: 'NewPatient@1234' });
      expect(reloginRes.status).toBe(200);

      // Account profile & avatar preset update
      const accUpdateRes = await patientAgent.patch('/api/auth/profile').send({
        firstName: 'Maya',
        lastName: 'Lin-Chen',
        phone: '+1-415-555-0199',
        timezone: 'America/Los_Angeles',
        avatarUrl: 'preset:pulse-teal',
      });
      expect(accUpdateRes.status).toBe(200);
      expect(accUpdateRes.body.data.user.lastName).toBe('Lin-Chen');
      expect(accUpdateRes.body.data.user.avatarUrl).toBe('preset:pulse-teal');

      // Active sessions + change password (rejects wrong current password, updates cleanly)
      const sessionsRes = await patientAgent.get('/api/auth/sessions');
      expect(sessionsRes.status).toBe(200);
      expect(Array.isArray(sessionsRes.body.data)).toBe(true);
      expect(sessionsRes.body.data.length).toBeGreaterThanOrEqual(1);

      const badPwdRes = await patientAgent.patch('/api/auth/change-password').send({
        currentPassword: 'WrongPassword!1',
        newPassword: 'PatientUpdated@2026',
      });
      expect(badPwdRes.status).toBe(400);

      const changePwdRes = await patientAgent.patch('/api/auth/change-password').send({
        currentPassword: 'NewPatient@1234',
        newPassword: 'PatientUpdated@2026',
      });
      expect(changePwdRes.status).toBe(200);
      expect(changePwdRes.body.data.changed).toBe(true);

      const logoutOthersRes = await patientAgent.post('/api/auth/logout-all');
      expect(logoutOthersRes.status).toBe(200);

      // Submit consultation review for completed visit + duplicate check
      const reviewRes = await patientAgent
        .post(`/api/appointments/${completeTargetId}/review`)
        .send({ rating: 5, comment: 'Thorough and compassionate care!' });
      expect(reviewRes.status).toBe(201);
      expect(reviewRes.body.data.review.rating).toBe(5);

      const dupReviewRes = await patientAgent
        .post(`/api/appointments/${completeTargetId}/review`)
        .send({ rating: 4 });
      expect(dupReviewRes.status).toBe(409);

      const logoutRes = await patientAgent.post('/api/auth/logout');
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.data.loggedOut).toBe(true);
    });
  });

  describe('PulsePay Self-Hosted INR Payment Gateway', () => {
    it('supports PaymentIntent creation, Luhn/decline validation, card/UPI/netbanking/wallet confirmation, PDF receipt, and auto-refund on cancel', async () => {
      const patientAgent = request.agent(app);
      const loginRes = await patientAgent
        .post('/api/auth/login')
        .send({ email: 'maya.lin@test.pulsehealth.io', password: 'PatientUpdated@2026' });
      expect(loginRes.status).toBe(200);

      // 1. Create PaymentIntent for verified doctor (INR)
      const intentRes = await patientAgent.post('/api/payments/intents').send({
        doctorId: doctorProfileId,
        idempotencyKey: 'idem_test_pulsepay_01',
      });
      expect(intentRes.status).toBe(201);
      const intent = intentRes.body.data as {
        intentId: string;
        clientSecret: string;
        amount: number;
        currency: string;
        status: string;
        paymentMethodDetails: { qrPayload: string };
      };
      expect(intent.intentId.startsWith('pp_pi_')).toBe(true);
      expect(intent.currency).toBe('INR');
      expect(intent.status).toBe('requires_payment_method');
      expect(intent.paymentMethodDetails.qrPayload.startsWith('upi://pay?')).toBe(true);

      // Idempotent duplicate returns same intentId
      const intentDupRes = await patientAgent.post('/api/payments/intents').send({
        doctorId: doctorProfileId,
        idempotencyKey: 'idem_test_pulsepay_01',
      });
      expect(intentDupRes.status).toBe(201);
      expect(intentDupRes.body.data.intentId).toBe(intent.intentId);

      // 2. Reject invalid Luhn card number
      const invalidLuhnRes = await patientAgent
        .post(`/api/payments/intents/${intent.intentId}/confirm`)
        .send({
          clientSecret: intent.clientSecret,
          paymentMethodType: 'card',
          card: {
            cardNumber: '4111111111111112',
            expMonth: '12',
            expYear: '2029',
            cvv: '123',
            cardholderName: 'Maya Lin',
          },
        });
      expect(invalidLuhnRes.status).toBe(400);
      expect(invalidLuhnRes.body.error.code).toBe('INVALID_CARD_NUMBER');

      // 3. Test deterministic decline card ending in 0002 (valid Luhn: 4000000000000002 -> check Luhn? Let's use simulateOutcome: 'fail')
      const declinedRes = await patientAgent
        .post(`/api/payments/intents/${intent.intentId}/confirm`)
        .send({
          clientSecret: intent.clientSecret,
          paymentMethodType: 'upi_id',
          upiId: 'fail@okicici',
        });
      expect(declinedRes.status).toBe(402);
      expect(declinedRes.body.error.code).toBe('PAYMENT_DECLINED');

      // 4. Confirm with valid Luhn Visa card (4111111111111111)
      const confirmRes = await patientAgent
        .post(`/api/payments/intents/${intent.intentId}/confirm`)
        .send({
          clientSecret: intent.clientSecret,
          paymentMethodType: 'card',
          card: {
            cardNumber: '4111111111111111',
            expMonth: '12',
            expYear: '2029',
            cvv: '424',
            cardholderName: 'Maya Lin',
          },
        });
      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.data.status).toBe('succeeded');
      expect(confirmRes.body.data.paymentMethodDetails.brand).toBe('Visa');
      expect(confirmRes.body.data.paymentMethodDetails.last4).toBe('1111');
      expect(confirmRes.body.data.receiptNumber.startsWith('PP-RCPT-')).toBe(true);

      // 5. Pick open slot from live schedule and book linked to PaymentIntent
      const slotsLookup = await patientAgent
        .get(`/api/doctors/${doctorProfileId}/slots`)
        .query({ date: futureSlotDate });
      const openSlot = (slotsLookup.body.data.slots as Array<{ timeSlot: string; status: string }>).find(
        (s) => s.status === 'available' || s.status === 'fast-filling'
      );
      expect(openSlot).toBeTruthy();

      const bookPaidRes = await patientAgent.post('/api/appointments').send({
        doctorId: doctorProfileId,
        date: futureSlotDate,
        timeSlot: openSlot!.timeSlot,
        patientTimezone: 'Asia/Kolkata',
        visitType: 'video',
        paymentIntentId: intent.intentId,
        intake: {
          chiefComplaint: 'Paid PulsePay consultation check',
          symptoms: ['Fatigue'],
          severity: 'mild',
        },
      });
      expect(bookPaidRes.status).toBe(201);
      expect(bookPaidRes.body.data.paymentStatus).toBe('paid');
      expect(bookPaidRes.body.data.paymentIntentId).toBe(intent.intentId);
      const paidApptId = bookPaidRes.body.data.id as string;

      // 6. Stream vector PDF payment receipt
      const receiptPdfRes = await patientAgent
        .get(`/api/payments/${intent.intentId}/receipt/pdf`)
        .query({ inline: 'true' })
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      expect(receiptPdfRes.status).toBe(200);
      expect(receiptPdfRes.headers['content-type']).toContain('application/pdf');
      expect((receiptPdfRes.body as Buffer).subarray(0, 5).toString('utf8')).toBe('%PDF-');

      // 7. Cancel paid appointment -> automatic refund
      const cancelPaidRes = await patientAgent
        .patch(`/api/appointments/${paidApptId}/cancel`)
        .send({ reason: 'Testing auto-refund' });
      expect(cancelPaidRes.status).toBe(200);
      expect(cancelPaidRes.body.data.paymentStatus).toBe('refunded');

      const intentAfterRefund = await patientAgent.get(`/api/payments/${intent.intentId}`);
      expect(intentAfterRefund.status).toBe(200);
      expect(intentAfterRefund.body.data.status).toBe('refunded');
      expect(intentAfterRefund.body.data.refundReference.startsWith('PP-RFND-')).toBe(true);

      // 8. Also test UPI QR, NetBanking & Wallet intents
      const qrIntentRes = await patientAgent
        .post('/api/payments/intents')
        .send({ doctorId: doctorProfileId });
      expect(qrIntentRes.status).toBe(201);
      const qrConfirm = await patientAgent
        .post(`/api/payments/intents/${qrIntentRes.body.data.intentId}/confirm`)
        .send({
          clientSecret: qrIntentRes.body.data.clientSecret,
          paymentMethodType: 'upi_qr',
        });
      expect(qrConfirm.status).toBe(200);
      expect(qrConfirm.body.data.status).toBe('succeeded');

      const nbIntentRes = await patientAgent
        .post('/api/payments/intents')
        .send({ doctorId: doctorProfileId });
      const nbConfirm = await patientAgent
        .post(`/api/payments/intents/${nbIntentRes.body.data.intentId}/confirm`)
        .send({
          clientSecret: nbIntentRes.body.data.clientSecret,
          paymentMethodType: 'netbanking',
          netbanking: { bankCode: 'HDFC' },
        });
      expect(nbConfirm.status).toBe(200);
      expect(nbConfirm.body.data.paymentMethodDetails.bankName).toContain('HDFC');

      const walletIntentRes = await patientAgent
        .post('/api/payments/intents')
        .send({ doctorId: doctorProfileId });
      const walletConfirm = await patientAgent
        .post(`/api/payments/intents/${walletIntentRes.body.data.intentId}/confirm`)
        .send({
          clientSecret: walletIntentRes.body.data.clientSecret,
          paymentMethodType: 'wallet',
          wallet: { walletProvider: 'Amazon Pay' },
        });
      expect(walletConfirm.status).toBe(200);
      expect(walletConfirm.body.data.paymentMethodDetails.walletProvider).toBe('Amazon Pay');
    });
  });

  describe('Time-Scoped Video Consultation Links', () => {
    it('generates shared video call links only after paid video booking and auto-removes on expiry or completion', async () => {
      const patientAgent = request.agent(app);
      const patLoginRes = await patientAgent
        .post('/api/auth/login')
        .send({ email: 'maya.lin@test.pulsehealth.io', password: 'PatientUpdated@2026' });
      expect(patLoginRes.status).toBe(200);

      const doctorAgent = request.agent(app);
      const docLoginRes = await doctorAgent
        .post('/api/auth/login')
        .send({ email: 'dr.vance@test.pulsehealth.io', password: 'Doctor@1234' });
      expect(docLoginRes.status).toBe(200);

      // Find a future date with at least 4 available slots
      let slotDate = addDaysToDateStr(futureSlotDate, 1);
      let openSlots: Array<{ timeSlot: string; status: string }> = [];
      for (let offset = 1; offset <= 7; offset += 1) {
        const candidateDate = addDaysToDateStr(futureSlotDate, offset);
        const slotsRes = await patientAgent
          .get(`/api/doctors/${doctorProfileId}/slots`)
          .query({ date: candidateDate });
        const avail = (
          slotsRes.body.data.slots as Array<{ timeSlot: string; status: string }>
        ).filter((s) => s.status === 'available' || s.status === 'fast-filling');
        if (avail.length >= 4) {
          slotDate = candidateDate;
          openSlots = avail;
          break;
        }
      }
      expect(openSlots.length).toBeGreaterThanOrEqual(4);

      // Helper to create & pay a PulsePay intent
      const createPaidIntent = async () => {
        const piRes = await patientAgent
          .post('/api/payments/intents')
          .send({ doctorId: doctorProfileId });
        expect(piRes.status).toBe(201);
        const pi = piRes.body.data as { intentId: string; clientSecret: string };
        const confirmRes = await patientAgent
          .post(`/api/payments/intents/${pi.intentId}/confirm`)
          .send({
            clientSecret: pi.clientSecret,
            paymentMethodType: 'upi_qr',
          });
        expect(confirmRes.status).toBe(200);
        return pi.intentId;
      };

      // 1. Unpaid video booking -> NO video call link
      const unpaidRes = await patientAgent.post('/api/appointments').send({
        doctorId: doctorProfileId,
        date: slotDate,
        timeSlot: openSlots[0].timeSlot,
        patientTimezone: 'Asia/Kolkata',
        visitType: 'video',
        intake: { chiefComplaint: 'Unpaid test checkup', symptoms: ['Fatigue'], severity: 'mild' },
      });
      expect(unpaidRes.status).toBe(201);
      expect(unpaidRes.body.data.videoCall).toBeUndefined();

      // 2. Paid in-person booking -> NO video call link
      const inPersonPaidIntentId = await createPaidIntent();
      const inPersonPaidRes = await patientAgent.post('/api/appointments').send({
        doctorId: doctorProfileId,
        date: slotDate,
        timeSlot: openSlots[1].timeSlot,
        patientTimezone: 'Asia/Kolkata',
        visitType: 'in-person',
        paymentIntentId: inPersonPaidIntentId,
        intake: { chiefComplaint: 'In-clinic ECG follow-up', symptoms: ['Routine'], severity: 'mild' },
      });
      expect(inPersonPaidRes.status).toBe(201);
      expect(inPersonPaidRes.body.data.paymentStatus).toBe('paid');
      expect(inPersonPaidRes.body.data.videoCall).toBeUndefined();

      // 3. Paid video booking -> shared Meet link generated immediately for BOTH doctor & patient
      const videoPaidIntentId1 = await createPaidIntent();
      const paidVideoRes = await patientAgent.post('/api/appointments').send({
        doctorId: doctorProfileId,
        date: slotDate,
        timeSlot: openSlots[2].timeSlot,
        patientTimezone: 'Asia/Kolkata',
        visitType: 'video',
        paymentIntentId: videoPaidIntentId1,
        intake: { chiefComplaint: 'Telehealth palpitations review', symptoms: ['Palpitations'], severity: 'moderate' },
      });
      expect(paidVideoRes.status).toBe(201);
      const videoApptId = paidVideoRes.body.data.id as string;
      expect(paidVideoRes.body.data.paymentStatus).toBe('paid');
      expect(paidVideoRes.body.data.videoCall?.joinUrl).toMatch(/^https:\/\/meet\.jit\.si\/PulseHealth-/);
      expect(paidVideoRes.body.data.videoCall?.expiresAt).toBe(paidVideoRes.body.data.scheduledEndUtc);

      const doctorFetchRes = await doctorAgent.get(`/api/appointments/${videoApptId}`);
      expect(doctorFetchRes.status).toBe(200);
      expect(doctorFetchRes.body.data.videoCall?.joinUrl).toBe(
        paidVideoRes.body.data.videoCall?.joinUrl
      );

      // 4. Doctor updates link to Zoom (patient forbidden) -> both see Zoom URL
      const forbiddenRes = await patientAgent
        .patch(`/api/appointments/${videoApptId}/meeting-link`)
        .send({ meetingLink: 'https://zoom.us/j/9988776655' });
      expect(forbiddenRes.status).toBe(403);

      const zoomUpdateRes = await doctorAgent
        .patch(`/api/appointments/${videoApptId}/meeting-link`)
        .send({ meetingLink: 'https://zoom.us/j/9988776655' });
      expect(zoomUpdateRes.status).toBe(200);
      expect(zoomUpdateRes.body.data.videoCall?.provider).toBe('zoom');
      expect(zoomUpdateRes.body.data.videoCall?.joinUrl).toBe('https://zoom.us/j/9988776655');

      const patientZoomView = await patientAgent.get(`/api/appointments/${videoApptId}`);
      expect(patientZoomView.body.data.videoCall?.joinUrl).toBe('https://zoom.us/j/9988776655');

      // 5. Completing consultation -> immediately auto-removes video call link from DB & API
      const completeRes = await doctorAgent
        .patch(`/api/appointments/${videoApptId}/complete`)
        .send({ doctorNotes: 'Completed telehealth consult.' });
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.data.videoCall?.status).toBe('removed');
      expect(completeRes.body.data.videoCall?.joinUrl).toBeUndefined();

      const completedDbDoc = await Appointment.findById(videoApptId).lean();
      expect(completedDbDoc?.meetingLink).toBeUndefined();
      expect(completedDbDoc?.meetingRemovedAt).toBeTruthy();

      // 6. Booking-time expiry -> sweepExpiredMeetingLinks auto-removes link even while status='confirmed'
      const videoPaidIntentId2 = await createPaidIntent();
      const expiryTargetRes = await patientAgent.post('/api/appointments').send({
        doctorId: doctorProfileId,
        date: slotDate,
        timeSlot: openSlots[3].timeSlot,
        patientTimezone: 'Asia/Kolkata',
        visitType: 'video',
        paymentIntentId: videoPaidIntentId2,
        intake: { chiefComplaint: 'Auto-expiry video test', symptoms: ['Checkup'], severity: 'mild' },
      });
      expect(expiryTargetRes.status).toBe(201);
      const expiryApptId = expiryTargetRes.body.data.id as string;
      expect(expiryTargetRes.body.data.videoCall?.joinUrl).toBeTruthy();

      const pastInstant = new Date(Date.now() - 5000);
      await Appointment.updateOne(
        { _id: expiryApptId },
        {
          $set: {
            status: 'confirmed',
            scheduledStartUtc: new Date(Date.now() - 35 * 60 * 1000),
            scheduledEndUtc: pastInstant,
            meetingExpiresAt: pastInstant,
          },
        }
      );

      const sweptCount = await sweepExpiredMeetingLinks();
      expect(sweptCount).toBeGreaterThanOrEqual(1);

      const dbAfterExpiry = await Appointment.findById(expiryApptId).lean();
      expect(dbAfterExpiry?.meetingLink).toBeUndefined();
      expect(dbAfterExpiry?.meetingRemovedAt).toBeTruthy();

      const patientExpiredView = await patientAgent.get(`/api/appointments/${expiryApptId}`);
      expect(patientExpiredView.status).toBe(200);
      expect(patientExpiredView.body.data.videoCall?.status).toBe('removed');
      expect(patientExpiredView.body.data.videoCall?.joinUrl).toBeUndefined();

      // 7. Doctor analytics & platform fee deduction (12%) check
      const patForbiddenAnalytics = await patientAgent.get('/api/doctors/me/analytics');
      expect(patForbiddenAnalytics.status).toBe(403);

      const analyticsRes = await doctorAgent.get('/api/doctors/me/analytics');
      expect(analyticsRes.status).toBe(200);
      const analytics = analyticsRes.body.data as {
        platformFeeRate: number;
        allTime: {
          totalBookings: number;
          completedCount: number;
          paidBookingsCount: number;
          grossEarnings: number;
          platformFeeDeducted: number;
          netEarnings: number;
        };
        dailyTrend: Array<{ date: string; totalBookings: number }>;
        recentLedger: Array<{
          appointmentId: string;
          grossAmount: number;
          platformFeeDeducted: number;
          netEarnings: number;
        }>;
      };
      expect(analytics.platformFeeRate).toBe(0.12);
      expect(analytics.allTime.paidBookingsCount).toBeGreaterThanOrEqual(3);
      expect(analytics.allTime.grossEarnings).toBeGreaterThan(0);
      expect(analytics.allTime.netEarnings).toBe(
        analytics.allTime.grossEarnings - analytics.allTime.platformFeeDeducted
      );
      expect(analytics.dailyTrend).toHaveLength(7);
      const paidEntry = analytics.recentLedger.find((e) => e.appointmentId === videoApptId);
      expect(paidEntry).toBeTruthy();
      expect(paidEntry!.platformFeeDeducted).toBe(Math.round(paidEntry!.grossAmount * 0.12));
      expect(paidEntry!.netEarnings).toBe(
        paidEntry!.grossAmount - paidEntry!.platformFeeDeducted
      );
    });
  });
});
