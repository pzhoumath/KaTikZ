## Base change

Consider the Cartesian square
$$
\begin{tikzcd}
X' \arrow[r,"g'"] \arrow[d,"f'"'] & X \arrow[d,"f"] \\
Y' \arrow[r,"g"'] & Y
\end{tikzcd}
$$
The base change map is
\[
g^* Rf_* \mathcal F \to Rf'_* (g')^* \mathcal F.
\]

The blue arrow $\tikz{\draw[blue,->] (0,0) -- (0.5,0);}$ depicts the direction of a map $f:X\to Y$.

## A decorated crossing

\[
\begin{tikzpicture}[thick]
  \draw (0,0) to[out=90,in=-90] (1,2);
  \draw[blue] (1,0) to[out=90,in=-90]
    node[pos=.25,fill,circle,inner sep=2pt] {} (0,2);
  \node[below] at (0,0) {$i$};
  \node[below] at (1,0) {$j$};
\end{tikzpicture}
\]
