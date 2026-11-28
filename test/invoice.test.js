'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

function invoiceTotals(order) {
  var result = invoice.computeInvoiceFigures(order);
  return {
    subtotal: result.subtotal,
    discount: result.discount,
    tax: result.tax,
    cgst: result.cgst,
    sgst: result.sgst,
    total: result.total
  };
}

function recordedOrder(items, coupon, billed) {
  return {
    items: items,
    coupon: coupon,
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  };
}

function paise(value) {
  return Math.round(Number(value) * 100);
}

function renderedRows(order) {
  var html = invoice.render(order);
  var tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/);
  assert.ok(tbody, 'invoice should render line rows');
  return Array.from(tbody[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)).map(function (row) {
    var cells = Array.from(row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)).map(function (cell) {
      return cell[1].replace(/<[^>]*>/g, '').trim();
    });
    assert.equal(cells.length, 10, 'invoice rows should expose discount, taxable, GST, and gross values');
    function cellPaise(index) {
      return paise(cells[index].replace(/[^0-9.-]/g, ''));
    }
    return {
      discount: Math.abs(cellPaise(6)),
      taxable: cellPaise(7),
      tax: cellPaise(8),
      gross: cellPaise(9)
    };
  });
}

function assertRowsReconcile(order) {
  var figures = invoice.computeInvoiceFigures(order);
  var rows = renderedRows(order);
  var sums = rows.reduce(function (sum, row) {
    sum.discount += row.discount;
    sum.taxable += row.taxable;
    sum.tax += row.tax;
    sum.gross += row.gross;
    assert.equal(row.gross - row.discount, row.taxable);
    return sum;
  }, { discount: 0, taxable: 0, tax: 0, gross: 0 });

  assert.equal(sums.gross, paise(figures.subtotal));
  assert.equal(sums.discount, paise(figures.discount));
  assert.equal(sums.taxable, paise(figures.subtotal - figures.discount));
  assert.equal(sums.tax, paise(figures.tax));
  assert.equal(sums.taxable + sums.tax, paise(figures.total));
}

test('CORRECTED BEHAVIOUR: HSN-only invoice GST breakdown matches billed HSN slab', function () {
  // Before the fix, this invoice used 18% fallback GST: ₹36 tax and ₹236 total.
  var items = [{ id: 1, sku: 'GRN-001', name: 'Rice', hsn: '1006', price: 100, qty: 2 }];
  var billed = pricing.computeTotals(items, '');
  var order = recordedOrder(items, '', billed);
  var invoiced = invoice.computeInvoiceFigures(order);

  assert.deepEqual(invoiceTotals(order), {
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    cgst: billed.cgst,
    sgst: billed.sgst,
    total: billed.total
  });
  assert.deepEqual(
    invoiced.rows,
    [{
      name: 'Rice', sku: 'GRN-001', hsn: '1006', qty: 2, price: 100,
      gstPercent: 5, line: 200, lineTax: 10
    }]
  );
  assertRowsReconcile(order);
});

test('CORRECTED BEHAVIOUR: invoice applies the same capped SAVE10 discount and post-discount GST as billing', function () {
  // Before the fix, invoice figures were ₹236 discount, ₹360 tax, and ₹2,124 total.
  var items = [{ id: 2, name: 'Tea', hsn: '0902', price: 2000, qty: 1, gstRate: 18 }];
  var billed = pricing.computeTotals(items, 'SAVE10');
  var order = recordedOrder(items, 'SAVE10', billed);
  var invoiced = invoice.computeInvoiceFigures(order);

  assert.deepEqual(invoiceTotals(order), {
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    cgst: billed.cgst,
    sgst: billed.sgst,
    total: billed.total
  });
  assert.deepEqual(invoiceTotals(order), {
    subtotal: 2000,
    discount: 150,
    tax: 333,
    cgst: 166.5,
    sgst: 166.5,
    total: 2183
  });
  assert.deepEqual(invoiced.rows, [{
    name: 'Tea', sku: '-', hsn: '0902', qty: 1, price: 2000,
    gstPercent: 18, line: 2000, lineTax: 333
  }]);
  var html = invoice.render(order);
  assert.match(html, />Discount</);
  assert.match(html, />Taxable Value</);
  assert.match(html, />Gross Before Coupon</);
  assert.match(html, /Coupon Discount \(SAVE10\)/);
  assert.match(html, /-₹150\.00/);
  assert.match(html, /₹1850\.00/);
  assertRowsReconcile(order);
});

test('CORRECTED BEHAVIOUR: fractional gstRate is interpreted consistently with billing', function () {
  var items = [{ id: 4, name: 'Legacy Rate Item', hsn: '', price: 100, qty: 1, gstRate: 0.18 }];
  var billed = pricing.computeTotals(items, '');
  var order = recordedOrder(items, '', billed);
  var invoiced = invoice.computeInvoiceFigures(order);

  assert.deepEqual(invoiceTotals(order), {
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    cgst: billed.cgst,
    sgst: billed.sgst,
    total: billed.total
  });
  assert.deepEqual(invoiced.rows, [{
    name: 'Legacy Rate Item', sku: '-', hsn: '-', qty: 1, price: 100,
    gstPercent: 18, line: 100, lineTax: 18
  }]);
  assertRowsReconcile(order);
});

test('CORRECTED BEHAVIOUR: invoice does not apply an inactive coupon that billing rejects', function () {
  // Before the fix, the invoice applied DIWALI20 for ₹210 despite it being inactive.
  var items = [{ id: 3, name: 'Oil', hsn: '1512', price: 1000, qty: 1, gstRate: 5 }];
  var billed = pricing.computeTotals(items, 'DIWALI20');
  var order = recordedOrder(items, 'DIWALI20', billed);
  var invoiced = invoice.computeInvoiceFigures(order);

  assert.deepEqual(invoiceTotals(order), {
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    cgst: billed.cgst,
    sgst: billed.sgst,
    total: billed.total
  });
  assert.deepEqual(invoiceTotals(order), {
    subtotal: 1000,
    discount: 0,
    tax: 50,
    cgst: 25,
    sgst: 25,
    total: 1050
  });
  assert.deepEqual(invoiced.rows, [{
    name: 'Oil', sku: '-', hsn: '1512', qty: 1, price: 1000,
    gstPercent: 5, line: 1000, lineTax: 50
  }]);
  assertRowsReconcile(order);
});

test('CORRECTED BEHAVIOUR: three five-paise WELCOME lines allocate rounding remainder and reconcile', function () {
  var items = [
    { id: 11, name: 'A', hsn: '1006', price: 0.05, qty: 1 },
    { id: 12, name: 'B', hsn: '1006', price: 0.05, qty: 1 },
    { id: 13, name: 'C', hsn: '1006', price: 0.05, qty: 1 }
  ];
  var billed = pricing.computeTotals(items, 'WELCOME');
  var order = recordedOrder(items, 'WELCOME', billed);
  var rows = renderedRows(order);

  assert.deepEqual(rows.map(function (row) { return row.discount; }), [1, 0, 0]);
  assert.deepEqual(rows.map(function (row) { return row.taxable; }), [4, 5, 5]);
  assertRowsReconcile(order);
  assert.deepEqual(renderedRows(order), rows, 'rounding remainder allocation should be deterministic');
});

test('CORRECTED BEHAVIOUR: all four recorded historical totals stay authoritative when current pricing differs', function () {
  var items = [{ id: 14, name: 'Oil', hsn: '1512', price: 1000, qty: 1, gstRate: 0.05 }];
  var order = {
    items: items,
    coupon: 'DIWALI20',
    subtotal: 1000,
    discount: 200,
    tax: 40,
    total: 840
  };
  var current = pricing.computeTotals(items, 'DIWALI20');

  assert.notEqual(current.total, order.total);
  assert.deepEqual(invoiceTotals(order), {
    subtotal: 1000,
    discount: 200,
    tax: 40,
    cgst: 20,
    sgst: 20,
    total: 840
  });
  assert.deepEqual(renderedRows(order), [{ discount: 20000, taxable: 80000, tax: 4000, gross: 100000 }]);
  assertRowsReconcile(order);
});

test('CORRECTED BEHAVIOUR: partial recorded totals are rejected instead of mixed with recalculated values', function () {
  var order = {
    items: [{ id: 15, name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
    subtotal: 100,
    tax: 5
  };

  assert.throws(function () {
    invoice.computeInvoiceFigures(order);
  }, /all four recorded summary fields|complete recorded summary/i);
});
