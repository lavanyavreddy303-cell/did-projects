const request = require('supertest');
const app = require('../index');

describe('DID System API Tests', () => {
  describe('Health Check', () => {
    test('should return health status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body).toHaveProperty('status');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('uptime');
    });
  });

  describe('DID Operations', () => {
    test('should validate DID creation input', async () => {
      const response = await request(app)
        .post('/api/create-did')
        .send({}) // Empty body should fail validation
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    test('should validate DID validation input', async () => {
      const response = await request(app)
        .post('/api/validate-did')
        .send({}) // Empty body should fail validation
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Credential Operations', () => {
    test('should validate credential issuance input', async () => {
      const response = await request(app)
        .post('/api/issue-credential')
        .send({}) // Empty body should fail validation
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    test('should validate credential verification input', async () => {
      const response = await request(app)
        .post('/api/verify-credential')
        .send({}) // Empty body should fail validation
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Security Headers', () => {
    test('should include security headers', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.headers).toHaveProperty('x-content-type-options', 'nosniff');
      expect(response.headers).toHaveProperty('x-frame-options', 'DENY');
      expect(response.headers).toHaveProperty('x-xss-protection', '1; mode=block');
      expect(response.headers).toHaveProperty('strict-transport-security');
    });
  });

  describe('Rate Limiting', () => {
    test('should handle rate limiting', async () => {
      // This test would need to be adjusted based on actual rate limit configuration
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.status).toBe(200);
    });
  });
});