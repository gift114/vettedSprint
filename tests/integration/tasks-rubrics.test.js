const test = require('node:test');
const assert = require('node:assert/strict');

test(
  'Task and rubric lifecycle, permissions and immutability',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const bcrypt = require('bcrypt');
    const crypto = require('node:crypto');
    const request = require('supertest');
    const db = require('../../src/config/database');
    const app = require('../../src/app');

    const api = '/api/v1/tasks';
    const password = 'TemporaryTestPassword123!';
    const suffix = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);
    const tokens = {};
    const users = {};

    const taskData = {
      title: `Docker assessment ${suffix}`,
      description: 'Assess container deployment skills',
      instructions: 'Build and deploy a containerized application.',
    };

    const rubricData = {
      title: 'Docker assessment rubric',
      description: 'Container deployment scoring guide',
      criteria: [
        {
          name: 'Dockerfile quality',
          description: 'Correct and efficient Dockerfile',
          weight: 40,
          max_score: 10,
        },
        {
          name: 'Deployment',
          description: 'Successful container deployment',
          weight: 35,
          max_score: 10,
        },
        {
          name: 'Documentation',
          description: 'Clear deployment instructions',
          weight: 25,
          max_score: 10,
        },
      ],
    };

    const auth = (role) => `Bearer ${tokens[role]}`;

    try {
      for (const role of ['admin', 'candidate', 'assessor']) {
        const email = `${role}-${suffix}@example.com`;

        const [user] = await db('users')
          .insert({
            full_name: `Test ${role}`,
            email,
            password_hash: passwordHash,
            role,
            is_active: true,
            email_verified_at: db.fn.now(),
          })
          .returning('*');

        users[role] = user;

        const login = await request(app)
          .post('/api/v1/accounts/login')
          .send({ email, password })
          .expect(200);

        tokens[role] = login.body.data.access_token;
        assert.ok(tokens[role]);
      }

      await request(app).get(api).expect(401);

      for (const role of ['candidate', 'assessor']) {
        await request(app)
          .post(api)
          .set('Authorization', auth(role))
          .send(taskData)
          .expect(403);
      }

      console.log('PASS: Authentication and administrator permissions');

      const created = await request(app)
        .post(api)
        .set('Authorization', auth('admin'))
        .send(taskData)
        .expect(201);

      const task = created.body.data;
      const version = task.version;
      const versionPath = `${api}/${task.id}/versions/${version.id}`;

      assert.equal(task.created_by, users.admin.id);
      assert.equal(version.created_by, users.admin.id);
      assert.equal(version.status, 'draft');
      assert.equal(version.version_number, 1);

      console.log('PASS: Task creation and ownership');

      await request(app)
        .get(`${api}/${task.id}`)
        .set('Authorization', auth('candidate'))
        .expect(404);

      await request(app)
        .get(`${api}/${task.id}`)
        .set('Authorization', auth('assessor'))
        .expect(404);

      const draftList = await request(app)
        .get(`${api}?limit=100`)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.ok(!draftList.body.data.some((item) => item.id === task.id));

      console.log('PASS: Unpublished tasks are hidden');

      await request(app)
        .patch(versionPath)
        .set('Authorization', auth('admin'))
        .send({ title: `Updated Docker assessment ${suffix}` })
        .expect(200);

      await request(app)
        .patch(versionPath)
        .set('Authorization', auth('candidate'))
        .send({ title: 'Unauthorized change' })
        .expect(403);

      await request(app)
        .post(`${versionPath}/publish`)
        .set('Authorization', auth('admin'))
        .expect(409);

      console.log('PASS: Draft editing and mandatory rubric');

      await request(app)
        .put(`${versionPath}/rubric`)
        .set('Authorization', auth('admin'))
        .send({
          ...rubricData,
          criteria: [{ ...rubricData.criteria[0], weight: 90 }],
        })
        .expect(400);

      await request(app)
        .put(`${versionPath}/rubric`)
        .set('Authorization', auth('candidate'))
        .send(rubricData)
        .expect(403);

      const saved = await request(app)
        .put(`${versionPath}/rubric`)
        .set('Authorization', auth('admin'))
        .send(rubricData)
        .expect(200);

      const rubric = saved.body.data;

      assert.equal(rubric.criteria.length, 3);
      assert.equal(
        rubric.criteria.reduce((sum, item) => sum + Number(item.weight), 0),
        100
      );

      console.log('PASS: Rubric creation and weight validation');

      await request(app)
        .get(`${versionPath}/rubric`)
        .set('Authorization', auth('assessor'))
        .expect(404);

      const publication = await request(app)
        .post(`${versionPath}/publish`)
        .set('Authorization', auth('admin'))
        .expect(200);

      assert.equal(publication.body.data.status, 'published');
      assert.equal(publication.body.data.published_by, users.admin.id);
      assert.ok(publication.body.data.published_at);

      console.log('PASS: Publication and publisher tracking');

      await request(app)
        .get(`${api}/${task.id}`)
        .set('Authorization', auth('candidate'))
        .expect(200);

      await request(app)
        .get(`${versionPath}/rubric`)
        .set('Authorization', auth('assessor'))
        .expect(200);

      await request(app)
        .get(`${versionPath}/rubric`)
        .set('Authorization', auth('candidate'))
        .expect(403);

      console.log('PASS: Published task and rubric access control');

      await request(app)
        .patch(versionPath)
        .set('Authorization', auth('admin'))
        .send({ title: 'Illegal modification' })
        .expect(409);

      await request(app)
        .put(`${versionPath}/rubric`)
        .set('Authorization', auth('admin'))
        .send(rubricData)
        .expect(409);

      await request(app)
        .post(`${versionPath}/publish`)
        .set('Authorization', auth('admin'))
        .expect(409);

      console.log('PASS: Published version API immutability');

      await assert.rejects(
        db('task_versions')
          .where({ id: version.id })
          .update({ title: 'Direct database modification' }),
        { code: '23514' }
      );

      await assert.rejects(
        db('rubrics')
          .where({ id: rubric.id })
          .update({ title: 'Direct rubric modification' }),
        { code: '23514' }
      );

      await assert.rejects(
        db('rubric_criteria')
          .where({ rubric_id: rubric.id })
          .update({ weight: 10 }),
        { code: '23514' }
      );

      console.log('PASS: Database-level immutability');

      const nextVersion = await request(app)
        .post(`${api}/${task.id}/versions`)
        .set('Authorization', auth('admin'))
        .send({ ...taskData, title: 'Docker assessment V2' })
        .expect(201);

      assert.equal(nextVersion.body.data.version_number, 2);
      assert.equal(nextVersion.body.data.status, 'draft');

      const candidateView = await request(app)
        .get(`${api}/${task.id}`)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(candidateView.body.data.versions.length, 1);
      assert.equal(candidateView.body.data.versions[0].id, version.id);

      const publishedList = await request(app)
        .get(`${api}?limit=100`)
        .set('Authorization', auth('candidate'))
        .expect(200);

      const visibleTask = publishedList.body.data.find(
        (item) => item.id === task.id
      );

      assert.ok(visibleTask);
      assert.equal(visibleTask.version_id, version.id);

      console.log('PASS: Versioning preserves published task visibility');

      const concurrentVersions = await Promise.all(
        [3, 4].map((number) =>
          request(app)
            .post(`${api}/${task.id}/versions`)
            .set('Authorization', auth('admin'))
            .send({
              ...taskData,
              title: `Concurrent version ${number}`,
            })
            .expect(201)
        )
      );

      assert.deepEqual(
        concurrentVersions
          .map((response) => response.body.data.version_number)
          .sort((a, b) => a - b),
        [3, 4]
      );

      console.log('PASS: Concurrent version numbering');

      const draftId = nextVersion.body.data.id;
      const draftPath = `${api}/${task.id}/versions/${draftId}`;

      await request(app)
        .put(`${draftPath}/rubric`)
        .set('Authorization', auth('admin'))
        .send(rubricData)
        .expect(200);

      const [editResult, publishResult] = await Promise.all([
        request(app)
          .put(`${draftPath}/rubric`)
          .set('Authorization', auth('admin'))
          .send({
            ...rubricData,
            title: 'Concurrent rubric update',
          }),
        request(app)
          .post(`${draftPath}/publish`)
          .set('Authorization', auth('admin')),
      ]);

      assert.equal(publishResult.status, 200);
      assert.ok([200, 409].includes(editResult.status));

      const finalRubric = await request(app)
        .get(`${draftPath}/rubric`)
        .set('Authorization', auth('admin'))
        .expect(200);

      assert.equal(
        finalRubric.body.data.title,
        editResult.status === 200
          ? 'Concurrent rubric update'
          : rubricData.title
      );

      assert.equal(
        finalRubric.body.data.criteria.reduce(
          (sum, criterion) => sum + Number(criterion.weight),
          0
        ),
        100
      );

      await request(app)
        .put(`${draftPath}/rubric`)
        .set('Authorization', auth('admin'))
        .send(rubricData)
        .expect(409);

      console.log('PASS: Concurrent rubric editing and publication');
    } finally {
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
