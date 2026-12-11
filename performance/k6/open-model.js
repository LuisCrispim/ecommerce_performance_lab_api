import { login, runBusinessFlow } from './lib/flow.js';

const rate = Number(__ENV.RATE || 2);
const preAllocatedVUs = Number(__ENV.PREALLOCATED_VUS || 10);
const maxVUs = Number(__ENV.MAX_VUS || 30);

if (!Number.isInteger(rate) || rate < 1) {
  throw new Error('RATE deve ser um inteiro maior que zero.');
}
if (!Number.isInteger(preAllocatedVUs) || preAllocatedVUs < 1) {
  throw new Error('PREALLOCATED_VUS deve ser um inteiro maior que zero.');
}
if (!Number.isInteger(maxVUs) || maxVUs < preAllocatedVUs) {
  throw new Error('MAX_VUS deve ser um inteiro maior ou igual a PREALLOCATED_VUS.');
}

export const options = {
  scenarios: {
    open_workload: {
      executor: 'constant-arrival-rate',
      rate,
      timeUnit: '1s',
      duration: __ENV.DURATION || '30s',
      preAllocatedVUs,
      maxVUs,
      gracefulStop: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
    registration_success_rate: ['rate>0.99'],
    business_flow_duration: ['p(95)<2000'],
  },
};

export function setup() {
  return login();
}

export default function (data) {
  runBusinessFlow(data);
}
