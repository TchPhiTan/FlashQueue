import http from 'k6/http'
import { check, sleep } from 'k6'

const users = Number(__ENV.VUS || 1)
export const options = {
  scenarios: { checkout: { executor: 'per-vu-iterations', vus: users, iterations: 1, maxDuration: '2m' } },
  thresholds: { checks: ['rate==1'] },
  summaryTrendStats: ['min', 'med', 'avg', 'p(95)', 'max'],
}
const terminal = ['CONFIRMED', 'REJECTED_OUT_OF_STOCK', 'FAILED']
export default function () {
  const url = __ENV.BASE_URL + '/api'
  const started = Date.now()
  const record = {
    vu: __VU,
    requests: 0,
    postStatus: null,
    orderId: null,
    status: null,
    apiMs: null,
    observedMs: null,
    sessionStatus: null,
    polls: 0,
    http429: 0,
    http5xx: 0,
    timeouts: 0,
  }
  function count(res) {
    record.requests++
    if (res.status === 429) record.http429++
    if (res.status >= 500) record.http5xx++
    if (res.error_code === 1050) record.timeouts++
    return res
  }
  try {
    const session = count(
      http.post(url + '/sessions', '{}', { headers: { 'Content-Type': 'application/json' } }),
    )
    record.sessionStatus = session.status
    if (!check(session, { 'guest session created': (r) => r.status === 201 })) return
    const headers = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + session.json('token'),
      'Idempotency-Key': __ENV.RUN_ID + '-' + __VU,
    }
    const body = JSON.stringify({ saleId: __ENV.SALE_ID, productId: 'airpods-max', quantity: 1 })
    const before = Date.now()
    const received = count(
      http.post(url + (__ENV.MODE === 'sync' ? '/benchmark/orders' : '/orders'), body, {
        headers,
        timeout: '45s',
        tags: { operation: 'submit' },
      }),
    )
    record.apiMs = received.timings.duration
    record.postStatus = received.status
    if (
      !check(received, {
        'submitted order accepted': (r) => r.status === (__ENV.MODE === 'sync' ? 200 : 202),
      })
    )
      return
    record.orderId = received.json('id')
    record.status = received.json('status')
    while (!terminal.includes(record.status) && Date.now() - before < 60000) {
      sleep(0.1)
      const result = count(
        http.get(url + '/orders/' + record.orderId, { headers, tags: { operation: 'poll' } }),
      )
      record.polls++
      if (!check(result, { 'poll succeeded': (r) => r.status === 200 })) return
      record.status = result.json('status')
    }
    record.observedMs = Date.now() - before
    check(record, {
      'terminal business result': (r) => r.status === 'CONFIRMED' || r.status === 'REJECTED_OUT_OF_STOCK',
    })
  } finally {
    console.log(JSON.stringify({ ...record, elapsedMs: Date.now() - started }))
  }
}
