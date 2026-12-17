export interface SampleSyllabus {
  id: string;
  label: string;
  courseTitle: string;
  weeklyHours: number;
  sessionLengthMinutes: number;
  syllabusText: string;
}

export const SAMPLE_SYLLABI: SampleSyllabus[] = [
  {
    id: 'algorithms',
    label: 'Algorithms & Data Structures',
    courseTitle: 'CS 301: Algorithms & Data Structures',
    weeklyHours: 10,
    sessionLengthMinutes: 60,
    syllabusText: `Course: CS 301 — Design and Analysis of Algorithms
Module 1: Asymptotic Analysis & Recurrences
- Big-O, Omega, and Theta notation; loop invariants
- Solving recurrences via recursion trees and Master Theorem
Module 2: Divide-and-Conquer & Sorting
- Merge sort, quicksort randomized pivot analysis, lower bounds for comparison sorting
- Counting sort, radix sort, and linear-time selection
Module 3: Balanced Search Trees & Hashing
- AVL rotations, Red-Black tree invariants, B-trees for disk storage
- Universal hashing, open addressing vs chaining
Module 4: Graph Algorithms
- BFS, DFS, topological sort, strongly connected components
- Shortest paths: Dijkstra, Bellman-Ford, Floyd-Warshall
- Minimum Spanning Trees: Kruskal and Prim
Module 5: Dynamic Programming & Greedy Choice
- Optimal substructure, memoization vs tabulation, knapsack, LCS, edit distance
- Greedy choice property: interval scheduling, Huffman coding`,
  },
  {
    id: 'neurobiology',
    label: 'Cellular Neurobiology',
    courseTitle: 'BIO 240: Cellular Neurobiology',
    weeklyHours: 8,
    sessionLengthMinutes: 50,
    syllabusText: `Course: BIO 240 — Cellular Neurobiology
Module 1: Membrane Biophysics & Resting Potential
- Lipid bilayer capacitance, ion channels, Nernst equilibrium potential
- Goldman-Hodgkin-Katz equation and Na+/K+ ATPase pump dynamics
Module 2: Action Potential Mechanics
- Voltage-gated Na+ and K+ channel kinetics, activation and inactivation gates
- Hodgkin-Huxley conductance model, refractory periods, saltatory conduction
Module 3: Synaptic Transmission
- Chemical vs electrical synapses, SNARE complex vesicle fusion
- Excitatory (AMPA/NMDA) and inhibitory (GABA-A/Glycine) postsynaptic potentials
Module 4: Synaptic Plasticity & Memory
- Long-term potentiation (LTP) and NMDA coincidence detection
- AMPA receptor trafficking, long-term depression (LTD), spike-timing plasticity`,
  },
  {
    id: 'macroeconomics',
    label: 'Intermediate Macroeconomics',
    courseTitle: 'ECON 202: Intermediate Macroeconomics',
    weeklyHours: 7,
    sessionLengthMinutes: 45,
    syllabusText: `Course: ECON 202 — Intermediate Macroeconomics
Module 1: National Income & Growth Accounting
- GDP measurement, real vs nominal output, Solow-Swan growth model
- Steady-state capital accumulation, total factor productivity, convergence
Module 2: Inflation, Money & Central Banking
- Quantity theory of money, Fisher equation, seigniorage
- Taylor rule, open market operations, liquidity traps
Module 3: Short-Run Fluctuations & IS-LM
- Goods market equilibrium (IS curve), money market equilibrium (LM curve)
- Fiscal vs monetary policy multipliers under fixed and floating exchange rates
Module 4: Aggregate Supply & Phillips Curve
- Sticky prices, expectations-augmented Phillips curve, Okun's law
- Disinflationary credibility and supply shock dynamics`,
  },
];
