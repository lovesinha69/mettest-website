"""Compare framing at the same viewport and make incomplete captures fail."""

import json


def check_results(results, out):
    differences = []
    states = 0
    for page, capture in results.items():
        approved, live = capture["approved"], capture["live"]
        if approved["window"] != live["window"]:
            differences.append([page, "viewport", approved["window"], live["window"]])
        expected, actual = approved["views"], live["views"]
        states += len(expected)
        for name in sorted(expected.keys() | actual.keys()):
            if expected.get(name) != actual.get(name):
                differences.append([page, name, expected.get(name), actual.get(name)])

    (out / "differences.json").write_text(json.dumps(differences, indent=2))
    print(
        f"{len(results)} pages, {states} photo views, {len(differences)} differences."
    )
    if (len(results), states) != (20, 82):
        raise RuntimeError("The browser did not measure the complete approved preview.")
    if differences:
        raise RuntimeError(
            "Photo framing differs. See differences.json in the artifacts."
        )
