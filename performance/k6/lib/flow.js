import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const API_USER_EMAIL = __ENV.API_USER_EMAIL || 'admin@ecommerce.local';
const API_USER_PASSWORD = __ENV.API_USER_PASSWORD || '123456';
const THINK_TIME = Number(__ENV.THINK_TIME || 1);

if (!Number.isFinite(THINK_TIME) || THINK_TIME < 0) {
  throw new Error('THINK_TIME deve ser um número maior ou igual a zero.');
}

export const searchCases = new SharedArray('product search cases', function () {
  return JSON.parse(open('../data/search-cases.json'));
});

export const createdUsers = new Counter('created_users');
export const registrationSuccess = new Rate('registration_success_rate');
export const businessFlowDuration = new Trend('business_flow_duration', true);

export function login() {
  const response = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email: API_USER_EMAIL, password: API_USER_PASSWORD }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { name: 'POST /auth/login' },
    },
  );
  const authenticated = check(response, {
    'login returns HTTP 200': (res) => res.status === 200,
    'login returns a JWT': (res) => Boolean(res.json('token')),
  });

  if (!authenticated) {
    throw new Error(`Não foi possível autenticar o usuário de teste (HTTP ${response.status}).`);
  }

  return { token: response.json('token') };
}

function think() {
  sleep(THINK_TIME);
}

function buildQuery(testCase, searchParameter) {
  const params = [
    `${searchParameter}=${encodeURIComponent(testCase.q)}`,
    `category=${encodeURIComponent(testCase.category)}`,
    `minPrice=${testCase.minPrice}`,
    `maxPrice=${testCase.maxPrice}`,
    'page=1',
    'limit=10',
  ];
  return params.join('&');
}

export function runBusinessFlow(data) {
  const uniqueEmail = `k6-${Date.now()}-${__VU}-${__ITER}-${Math.random()
    .toString(36)
    .slice(2, 10)}@example.test`;
  const registration = http.post(
    `${BASE_URL}/auth/register`,
    JSON.stringify({
      name: `k6 customer ${__VU}-${__ITER}`,
      email: uniqueEmail,
      password: 'Perf123456!',
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { name: 'POST /auth/register' },
    },
  );
  const registered = check(registration, {
    'registration returns HTTP 201': (res) => res.status === 201,
    'registration returns the generated email': (res) =>
      res.status === 201 && res.json('user.email') === uniqueEmail,
  });
  registrationSuccess.add(registered);
  if (registered) {
    createdUsers.add(1);
  }

  think();

  const testCase = searchCases[(__VU + __ITER - 1) % searchCases.length];
  const products = http.get(
    `${BASE_URL}/products?${buildQuery(testCase, 'search')}`,
    { tags: { name: 'GET /products' } },
  );
  check(products, {
    'product listing returns HTTP 200': (res) => res.status === 200,
    'product listing returns matching items': (res) =>
      res.status === 200 && res.json('items').length > 0,
  });

  think();

  const search = http.get(
    `${BASE_URL}/search/products?${buildQuery(testCase, 'q')}`,
    { tags: { name: 'GET /search/products' } },
  );
  check(search, {
    'product search returns HTTP 200': (res) => res.status === 200,
    'product search returns matching items': (res) =>
      res.status === 200 && res.json('items').length > 0,
  });

  think();

  const profile = http.get(`${BASE_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${data.token}` },
    tags: { name: 'GET /auth/me' },
  });
  check(profile, {
    'authenticated profile returns HTTP 200': (res) => res.status === 200,
    'authenticated profile contains a user': (res) =>
      res.status === 200 && Boolean(res.json('user.id')),
  });

  businessFlowDuration.add(
    registration.timings.duration +
      products.timings.duration +
      search.timings.duration +
      profile.timings.duration,
  );
}
