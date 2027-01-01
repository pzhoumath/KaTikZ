# Reading the arrows

## Base change

Both routes from $X'$ to $Y$ agree: $f\circ g'=g\circ f'$.

$$
\begin{tikzcd}[column sep=huge]
  X' \arrow[r,"g'",teal] \arrow[d,"f'"',purple]
    & X \arrow[d,"f",teal] \\
  Y' \arrow[r,"g"',purple] & Y
\end{tikzcd}
$$

## Adjunction

$F$ is left adjoint to $G$.

$$
\begin{tikzcd}[column sep=large]
  \mathcal A \arrow[r,bend left=35,"F",teal]
    & \mathcal B \arrow[l,bend left=35,"G",purple]
\end{tikzcd}
$$

## Exact triangle

The last map has degree $+1$.

\[
\begin{tikzcd}[column sep=small]
  L \arrow[rr,"\eta"] & & \cap\cup L \arrow[ld,"+1",purple] \\
  & \mu L \arrow[lu,"s",teal] &
\end{tikzcd}
\]

## From a submodule to a quotient

The kernel of $\pi$ is the image of $i$.

$$
\begin{tikzcd}
  K \arrow[r,hook,"i",teal] & M \arrow[r,two heads,"\pi",purple] & M/K
\end{tikzcd}
$$

## Vanishing paths

Two paths lead from $b$ to the critical values $p_1$ and $p_2$.

\[
\begin{tikzpicture}
  \draw[->,gray] (-2.5,0) -- (2.5,0);
  \draw[teal,thick,->] (0,1.5) to[bend right=25] (-1.8,0);
  \draw[purple,thick,->] (0,1.5) to[bend left=25] (1.8,0);
  \fill (0,1.5) circle (2pt) node[above] {$b$};
  \fill (-1.8,0) circle (2pt) node[below] {$p_1$};
  \fill (1.8,0) circle (2pt) node[below] {$p_2$};
\end{tikzpicture}
\]

## A cylinder

The dotted arc traces the hidden half of the lower rim.

$$
\begin{tikzpicture}[thick,teal]
  \draw (0,2) ellipse (1 and .3);
  \draw (-1,2) -- (-1,0)
    arc (-180:0:1 and .3) -- (1,2);
  \draw[dotted] (-1,0) arc (180:0:1 and .3);
\end{tikzpicture}
$$
