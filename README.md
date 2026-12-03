# SubnetLab

An IPv4 subnet calculator that runs in the browser. Open `index.html`, type an
address, read the answer. No build step, no dependencies, no server, no network calls.

I built it while studying for CCNA: the subnetting questions in the course are easy
to get wrong by hand, and the calculators online are either buried in ads or want an
account. This one is a single page you can keep open offline.

## What it shows

Give it an address inside a subnet (`192.168.10.130/26`) and it fills in:

- network address and CIDR, subnet mask, wildcard mask
- broadcast address and the usable host range
- usable hosts and total addresses, with the `/31` (RFC 3021) and `/32` rules handled
- classful class and a label for the range: private, loopback, link-local,
  carrier-grade NAT, documentation, multicast or public
- the address, mask and network address in binary, with the network bits
  highlighted and the host bits dimmed
- a split table: divide the subnet into `/27`, `/28`, `/29`, `/30` (or the next four
  prefixes) and see each piece with its range and host count

It accepts three input shapes:

```
192.168.10.130/26
172.16.5.130/255.255.240.0
10.0.0.5 255.255.0.0
```

## Run it

```bash
git clone https://github.com/mahmoud-eslamm/subnetlab.git
cd subnetlab
```

Then open `index.html` in any browser, or serve the folder:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

Opening the file directly works too: the scripts are plain `<script>` tags, not modules,
so nothing is blocked by the `file://` origin.

## Tests

```bash
node subnet.test.js
```

16 tests over the maths: parsing (including the junk it must reject), mask and
prefix round-trips, the `/0`, `/31` and `/32` edges, scope labels, and the subnet split.
Only `node:test` and `node:assert`, so there is nothing to install.

## How it is put together

| File | Job |
| --- | --- |
| `index.html` | the page: one input, three result blocks |
| `styles.css` | dark theme, grid layout, mobile breakpoint |
| `subnet.js` | all the maths as pure functions, no DOM. Works in the browser and under node |
| `app.js` | reads the input and renders the facts, the binary view and the split table |
| `subnet.test.js` | tests for `subnet.js` |

Addresses are handled as unsigned 32-bit integers, so a network is just
`address & mask` and a broadcast is `network | ~mask`. `subnet.js` has no dependencies,
which is why the same file can be tested under node without a bundler.

## Ideas for next

- IPv6 (`/64` maths is a different problem, big integers)
- a VLSM mode: give a list of subnet sizes and get a plan
- a "practice" mode that hides the answer and checks yours

## License

MIT.
