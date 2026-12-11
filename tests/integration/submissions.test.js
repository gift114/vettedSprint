const test = require('node:test');
const assert = require('node:assert/strict');

test(
  'Submission lifecycle, evidence security and ownership',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const crypto = require('node:crypto');
    const bcrypt = require('bcrypt');
    const request = require('supertest');
    const db = require('../../src/config/database');
    const app = require('../../src/app');
    const storage = require('../../src/services/storage.service');

    const api = '/api/v1/submissions';
    const suffix = crypto.randomUUID();
    const password = 'TemporaryTestPassword123!';
    const hash = await bcrypt.hash(password, 12);

    const users = {};
    const tokens = {};
    const uploadedFiles = new Map();

    const originalStorage = { ...storage };

    storage.uploadPrivateFile = async (data) => {
      const fileId = crypto.randomUUID();
      const filePath = `/skills-assessment/submissions/${data.fileName}`;

      uploadedFiles.set(fileId, data);

      return {
        fileId,
        filePath,
        fileName: data.fileName,
        size: Buffer.from(data.file, 'base64').length,
      };
    };

    storage.generateSignedUrl = (filePath, expiresIn) =>
      `https://example.com${filePath}?expires=${expiresIn}`;

    storage.deleteFile = async (fileId) => {
      uploadedFiles.delete(fileId);
    };

    const auth = (name) => `Bearer ${tokens[name]}`;

    try {
      for (const [name, role] of [
        ['admin', 'admin'],
        ['candidate', 'candidate'],
        ['other', 'candidate'],
        ['assessor', 'assessor'],
      ]) {
        const email = `${name}-${suffix}@example.com`;

        const [user] = await db('users')
          .insert({
            full_name: `Test ${name}`,
            email,
            password_hash: hash,
            role,
            is_active: true,
            email_verified_at: db.fn.now(),
          })
          .returning('*');

        users[name] = user;

        const login = await request(app)
          .post('/api/v1/accounts/login')
          .send({ email, password })
          .expect(200);

        tokens[name] = login.body.data.access_token;
      }

      const taskResult = await request(app)
        .post('/api/v1/tasks')
        .set('Authorization', auth('admin'))
        .send({
          title: `Submission assessment ${suffix}`,
          description: 'Container deployment assessment',
          instructions: 'Submit your deployment evidence.',
        })
        .expect(201);

      const task = taskResult.body.data;
      const version = task.version;

      const versionPath = `/api/v1/tasks/${task.id}/versions/${version.id}`;

      await request(app)
        .post(api)
        .set('Authorization', auth('candidate'))
        .send({ task_version_id: version.id })
        .expect(404);

      console.log('PASS: Unpublished assessment rejected');

      await request(app)
        .put(`${versionPath}/rubric`)
        .set('Authorization', auth('admin'))
        .send({
          title: 'Submission assessment rubric',
          criteria: [
            {
              name: 'Deployment quality',
              description: 'Successful deployment',
              weight: 100,
              max_score: 10,
            },
          ],
        })
        .expect(200);

      await request(app)
        .post(`${versionPath}/publish`)
        .set('Authorization', auth('admin'))
        .expect(200);

      await request(app).get(api).expect(401);

      for (const name of ['admin', 'assessor']) {
        await request(app)
          .post(api)
          .set('Authorization', auth(name))
          .send({ task_version_id: version.id })
          .expect(403);
      }

      const created = await request(app)
        .post(api)
        .set('Authorization', auth('candidate'))
        .send({ task_version_id: version.id })
        .expect(201);

      const submission = created.body.data;
      const path = `${api}/${submission.id}`;

      assert.equal(submission.status, 'draft');
      assert.equal(submission.candidate_id, users.candidate.id);

      await request(app)
        .post(api)
        .set('Authorization', auth('candidate'))
        .send({ task_version_id: version.id })
        .expect(409);

      console.log('PASS: Candidate-only creation and duplicate protection');

      await request(app)
        .get(path)
        .set('Authorization', auth('other'))
        .expect(404);

      await request(app)
        .patch(path)
        .set('Authorization', auth('other'))
        .send({ response_text: 'Unauthorized modification' })
        .expect(404);

      const otherList = await request(app)
        .get(api)
        .set('Authorization', auth('other'))
        .expect(200);

      assert.equal(otherList.body.data.length, 0);

      console.log('PASS: Submission ownership isolation');

      await request(app)
        .post(`${path}/finalize`)
        .set('Authorization', auth('candidate'))
        .expect(400);

      await request(app)
        .patch(path)
        .set('Authorization', auth('candidate'))
        .send({ response_text: 'Deployment completed successfully.' })
        .expect(200);

      console.log('PASS: Empty submission rejected and draft editable');

      const linkData = {
        label: 'GitHub repository',
        url: 'https://github.com/example/project',
      };

      await request(app)
        .post(`${path}/links`)
        .set('Authorization', auth('candidate'))
        .send({ ...linkData, url: 'http://example.com' })
        .expect(400);

      const link = await request(app)
        .post(`${path}/links`)
        .set('Authorization', auth('candidate'))
        .send(linkData)
        .expect(201);

      await request(app)
        .post(`${path}/links`)
        .set('Authorization', auth('candidate'))
        .send(linkData)
        .expect(409);

      console.log('PASS: HTTPS link validation and duplicate protection');

      const pdf = Buffer.from('%PDF-1.4\nTest evidence\n%%EOF');

      const upload = (name, body, type = 'application/pdf') =>
        request(app)
          .post(`${path}/files`)
          .set('Authorization', auth(name))
          .set('Content-Type', type)
          .set('X-File-Name', 'evidence.pdf')
          .send(body);

      await upload('candidate', Buffer.from('Invalid PDF')).expect(415);

      await upload('candidate', pdf, 'application/octet-stream').expect(415);

      await upload('candidate', Buffer.alloc(5 * 1024 * 1024 + 1)).expect(413);

      await upload('other', pdf).expect(404);

      assert.equal(uploadedFiles.size, 0);

      const fileResult = await upload('candidate', pdf).expect(201);
      const file = fileResult.body.data;

      assert.equal(file.original_name, 'evidence.pdf');
      assert.equal(file.size_bytes, pdf.length);
      assert.equal(uploadedFiles.size, 1);
      assert.equal(file.storage_path, undefined);
      assert.equal(file.storage_file_id, undefined);

      console.log('PASS: File validation and private upload metadata');

      const downloadPath = `${path}/files/${file.id}/download`;

      await request(app)
        .get(downloadPath)
        .set('Authorization', auth('other'))
        .expect(404);

      const download = await request(app)
        .get(downloadPath)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(download.body.data.expires_in, 300);
      assert.ok(download.body.data.download_url);

      console.log('PASS: Authorized temporary download');

      const temporaryFile = await upload('candidate', pdf).expect(201);

      await request(app)
        .delete(`${path}/files/${temporaryFile.body.data.id}`)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(uploadedFiles.size, 1);

      const temporaryLink = await request(app)
        .post(`${path}/links`)
        .set('Authorization', auth('candidate'))
        .send({
          label: 'Temporary evidence',
          url: 'https://example.com/temporary',
        })
        .expect(201);

      await request(app)
        .delete(`${path}/links/${temporaryLink.body.data.id}`)
        .set('Authorization', auth('candidate'))
        .expect(200);

      console.log('PASS: Draft evidence removal');

      const finalResults = await Promise.all(
        [1, 2].map(() =>
          request(app)
            .post(`${path}/finalize`)
            .set('Authorization', auth('candidate'))
        )
      );

      assert.deepEqual(
        finalResults.map((result) => result.status).sort(),
        [200, 409]
      );

      const final = await request(app)
        .get(path)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(final.body.data.status, 'submitted');
      assert.ok(final.body.data.submitted_at);
      assert.equal(final.body.data.files.length, 1);
      assert.equal(final.body.data.links.length, 1);

      console.log('PASS: Concurrent finalization permits only one success');

      await request(app)
        .patch(path)
        .set('Authorization', auth('candidate'))
        .send({ response_text: 'Illegal change' })
        .expect(409);

      await upload('candidate', pdf).expect(409);

      await request(app)
        .delete(`${path}/files/${file.id}`)
        .set('Authorization', auth('candidate'))
        .expect(409);

      await request(app)
        .delete(`${path}/links/${link.body.data.id}`)
        .set('Authorization', auth('candidate'))
        .expect(409);

      await assert.rejects(
        db('submissions')
          .where({ id: submission.id })
          .update({ response_text: 'Direct database change' }),
        { code: '23514' }
      );

      await assert.rejects(
        db('submission_links').where({ id: link.body.data.id }).del(),
        { code: '23514' }
      );

      await assert.rejects(
        db('submission_files').where({ id: file.id }).del(),
        { code: '23514' }
      );

      console.log('PASS: Submitted assessment and evidence immutability');

      await request(app)
        .get(downloadPath)
        .set('Authorization', auth('candidate'))
        .expect(200);

      console.log('PASS: Submitted evidence remains accessible to owner');
    } finally {
      Object.assign(storage, originalStorage);

      const ids = Object.values(users).map((user) => user.id);

      try {
        if (ids.length) {
          await db('sessions').whereIn('user_id', ids).del();

          await db('users').whereIn('id', ids).update({ is_active: false });
        }
      } finally {
        await db.destroy();
      }
    }
  }
);
