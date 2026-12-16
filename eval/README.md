# Evaluation set

`items.json` holds the fixed cases (56 so far): an original sentence, the words a reader
would select in it, what the app should say about that selection (`word`,
`unit`, `part` of a unit, or `loose` words that form no unit) and a reference
meaning written by hand. It includes split phrasal verbs, parts of units and
selections that are no unit. Do not change an item once runs exist; add new
ones instead (an older run then simply has no output for them). A fault in a
run, such as a unit written without its gap, stays in the run and counts
against it.

A **run** is the output of the annotation prompt (`prompts/annotate.md`) for
the 50 sentences, kept as `runs/NNN.txt` in the prompt's own line format. Its
first line (`% ...`) says when it was made, with which prompt version and by
which model.

## When the prompt or the model changes

1. Give the annotator the prompt and the sentences only (id and sentence),
   never the selections or references, and save its output as the next
   `runs/NNN.txt`.
2. Run `npm run eval`. It checks every run file, runs each item through the
   same lookup the app uses, writes `report.md` and prints the summary.
3. Read `report.md`: the newest run stands beside the previous one and the
   reference; rows whose output changed are marked.

The automatic score only says whether the selection was recognised as the
expected kind of thing. Whether a Turkish meaning is right is judged by a
person reading the table.

No model is called by the script, so it needs no key and costs nothing.
