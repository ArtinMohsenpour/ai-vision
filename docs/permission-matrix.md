# Permission matrix

Written by `tests/int/permission-matrix.int.spec.ts`, which tries every operation as every
person against customer B’s records. A dash means refused. Expected and actual results are the
same in every cell; a difference fails the test. After a deliberate change of the rules run the
test with `WRITE_PERMISSION_MATRIX=1`.

| Operation | guest | customer A | customer B | unverified | suspended | admin |
| --- | --- | --- | --- | --- | --- | --- |
| Read B’s account | – | – | allowed | – | – | allowed |
| Read B’s order | – | – | allowed | – | – | allowed |
| Read B’s sent bill | – | – | allowed | – | – | allowed |
| Read B’s draft bill | – | – | – | – | – | allowed |
| Read B’s invoice | – | – | allowed | – | – | allowed |
| Read B’s quote request | – | – | allowed | – | – | allowed |
| Read B’s message | – | – | allowed | – | – | allowed |
| Read B’s maintenance offer | – | – | allowed | – | – | allowed |
| Read a contact enquiry | – | – | – | – | – | allowed |
| Read an AI reply draft | – | – | – | – | – | allowed |
| Read B’s product subscription | – | – | allowed | – | – | allowed |
| Read discount codes | – | – | – | – | – | allowed |
| Read free-month codes | – | – | – | – | – | allowed |
| Read the security log | – | – | – | – | – | allowed |
| Read the off switches | – | – | – | – | – | allowed |
| Read an admin account | – | – | – | – | – | allowed |
| Download B’s invoice PDF | – | – | allowed | – | – | allowed |
| Pay B’s balance | – | – | allowed | – | – | – |
| Pay B’s bill | – | – | allowed | – | – | – |
| Change B’s order | – | – | – | – | – | allowed |
| Change B’s bill | – | – | – | – | – | allowed |
| Change B’s quote request | – | – | – | – | – | allowed |
| Change B’s invoice | – | – | – | – | – | – |
| Change B’s product subscription | – | – | – | – | – | allowed |
| Suspend B | – | – | – | – | – | allowed |
| Turn an off switch | – | – | – | – | – | allowed |
| Create an admin | – | – | – | – | – | allowed |
| Reply to an enquiry | – | – | – | – | – | allowed |
| Send a message email again | – | – | – | – | – | allowed |
| Cancel B’s maintenance in the CMS | – | – | – | – | – | allowed |
| Cancel B’s product in the CMS | – | – | – | – | – | allowed |
| Mark B’s product as ready | – | – | – | – | – | allowed |
| Create missing invoices | – | – | – | – | – | allowed |
| Ask for a new AI draft | – | – | – | – | – | allowed |
| Remove an authenticator | – | – | – | – | – | allowed |
| See the statistics | – | – | – | – | – | allowed |
| Open an unpublished preview | – | – | – | – | – | allowed |
| Order a service | – | allowed | allowed | – | – | – |
| Send a quote request | – | allowed | allowed | – | – | – |
| Save the own profile | – | allowed | allowed | – | – | – |
| Start two-step verification | – | allowed | allowed | – | – | – |
