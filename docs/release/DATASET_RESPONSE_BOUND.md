# Dataset provider response boundary

Public dataset discovery now enforces a 2,000,000-byte limit on the decoded response stream, rather than reading the entire response before checking its JavaScript string length. The reader is cancelled on incomplete or oversized responses and released on exit. Malformed UTF-8, unavailable bodies, stream errors and invalid JSON are failures, not successful empty results. Existing 12-record limit, provider endpoint and no-credentials behavior remain unchanged.

This is a browser resource bound, not a guarantee of upstream provider availability or a complete network byte quota. A browser may prefetch or deliver a chunk larger than the application limit. Native regression tests cover exact-size multibyte bodies, cancellation, missing bodies, invalid UTF-8 and interrupted streams. Actual live provider/CORS and hosted acceptance remain pending.
